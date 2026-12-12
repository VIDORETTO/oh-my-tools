import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadGolden, parseGolden } from "../src/eval/golden.ts";
import { OmtError } from "../src/errors.ts";
import { assertSafeOut, buildDraft, DEFAULT_OUT, readDraftSources } from "../../../scripts/golden/draft.ts";
import { loadFictionalCatalog } from "./fixtures/catalog-fictional/load.ts";

const VALID = `# Golden set (fictional example)
version = 1

[[query]]
text = "gravar a tela e gerar GIF"
lang = "pt"
expect = ["gh:acme/screen-gif#"]

[[query]]
text = "extract tables from a PDF"
lang = "en"
expect = ["gh:acme/toolkit#tools/pdf-extract", "gh:acme/pdf-kit#"]
notes = "either tool is fine"

[[query]]
text = "agendar consulta no dentista"
lang = "pt"
expect = []
`;

function golden(error: () => unknown): OmtError {
  try {
    error();
  } catch (caught) {
    expect(caught).toBeInstanceOf(OmtError);
    expect((caught as OmtError).code).toBe("golden_invalid");
    return caught as OmtError;
  }
  throw new Error("expected golden_invalid");
}

describe("golden set format", () => {
  it("parses queries with text, lang, expected ids, none and notes", () => {
    const set = parseGolden(VALID, "golden.toml");
    expect(set.queries).toEqual([
      { text: "gravar a tela e gerar GIF", lang: "pt", expect: ["gh:acme/screen-gif#"], line: 4 },
      { text: "extract tables from a PDF", lang: "en", expect: ["gh:acme/toolkit#tools/pdf-extract", "gh:acme/pdf-kit#"], notes: "either tool is fine", line: 9 },
      { text: "agendar consulta no dentista", lang: "pt", expect: [], line: 15 },
    ]);
  });

  it("loads from a file path", () => {
    const dir = mkdtempSync(join(tmpdir(), "omt-golden-"));
    try {
      const file = join(dir, "golden.toml");
      writeFileSync(file, VALID);
      expect(loadGolden(file).queries).toHaveLength(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("golden set errors (AC-041)", () => {
  it("names the line and field of a query without text", () => {
    const source = `[[query]]\ntext = "ok"\nlang = "en"\nexpect = []\n\n[[query]]\nlang = "pt"\nexpect = []\n`;
    const error = golden(() => parseGolden(source, "golden.toml"));
    expect(error.message).toBe('golden.toml:6: query 2, field "text": required string is missing');
  });

  it("names the line and field when expect is a string instead of a list", () => {
    const source = `[[query]]\ntext = "ok"\nlang = "en"\nexpect = "x"\n`;
    const error = golden(() => parseGolden(source, "golden.toml"));
    expect(error.message).toBe('golden.toml:4: query 1, field "expect": must be a list of capability ids, e.g. ["gh:owner/repo#"] or [] for none');
  });

  it("reports TOML syntax errors with their line", () => {
    const error = golden(() => parseGolden(`[[query]]\ntext = "unterminated\n`, "golden.toml"));
    expect(error.message).toMatch(/^golden\.toml:2: invalid TOML/);
  });

  it("rejects an unknown lang, a malformed id, an unknown field and an empty set", () => {
    expect(golden(() => parseGolden(`[[query]]\ntext = "a"\nlang = "es"\nexpect = []\n`, "g.toml")).message).toBe('g.toml:3: query 1, field "lang": must be "pt" or "en"');
    expect(golden(() => parseGolden(`[[query]]\ntext = "a"\nlang = "en"\nexpect = ["acme/tool"]\n`, "g.toml")).message).toBe(
      'g.toml:4: query 1, field "expect": "acme/tool" is not a capability id such as "gh:owner/repo#path"',
    );
    expect(golden(() => parseGolden(`[[query]]\ntext = "a"\nlang = "en"\nexpect = []\nexpected = []\n`, "g.toml")).message).toBe('g.toml:5: query 1, field "expected": unknown field');
    expect(golden(() => parseGolden(`version = 1\n`, "g.toml")).message).toBe('g.toml:1: field "query": the golden set has no [[query]] entries');
  });

  it("rejects a repeated query text", () => {
    const source = `[[query]]\ntext = "a"\nlang = "en"\nexpect = []\n[[query]]\ntext = "a"\nlang = "en"\nexpect = []\n`;
    expect(golden(() => parseGolden(source, "g.toml")).message).toBe('g.toml:6: query 2, field "text": repeats query 1');
  });
});

describe("golden set draft", () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it("drafts a parser-valid file from the catalog, every query marked TODO, with toolkit, owned, starred and none", () => {
    dir = mkdtempSync(join(tmpdir(), "omt-draft-"));
    const indexFile = join(dir, "index.db");
    loadFictionalCatalog(indexFile);
    const sources = readDraftSources(indexFile);
    const draft = buildDraft(sources);
    const set = parseGolden(draft, "golden.draft.toml");

    const todo = draft.split("\n").filter((line) => line === "# TODO: confirmar").length;
    expect(todo).toBe(set.queries.length);
    const ids = new Set(sources.map((source) => source.id));
    for (const query of set.queries) for (const id of query.expect) expect(ids.has(id)).toBe(true);
    const origins = new Set(set.queries.flatMap((query) => query.expect.map((id) => sources.find((s) => s.id === id)!.origin)));
    expect([...origins].sort()).toEqual(["owned", "starred", "toolkit"]);
    const none = set.queries.filter((query) => query.expect.length === 0).length;
    expect(none / set.queries.length).toBeGreaterThanOrEqual(0.25);
    expect(none / set.queries.length).toBeLessThanOrEqual(0.35);
    expect(new Set(set.queries.map((query) => query.lang))).toEqual(new Set(["pt", "en"]));
  });

  it("caps the draft at the requested size", () => {
    dir = mkdtempSync(join(tmpdir(), "omt-draft-"));
    const indexFile = join(dir, "index.db");
    loadFictionalCatalog(indexFile);
    const set = parseGolden(buildDraft(readDraftSources(indexFile), { size: 10 }), "d.toml");
    expect(set.queries).toHaveLength(10);
    expect(set.queries.filter((query) => query.expect.length === 0)).toHaveLength(3);
  });
});

describe("golden draft output guard (forbidden effect: draft in a versioned folder)", () => {
  const root = resolve(import.meta.dirname, "..", "..", "..");
  const refused = /^Refusing to write the draft to .*: inside the repository it may only go under eval\/local\/ \(git-ignored\)\.$/;

  it("defaults to the git-ignored eval/local/ folder", () => {
    expect(DEFAULT_OUT).toBe("eval/local/golden.draft.toml");
    expect(assertSafeOut(join(root, DEFAULT_OUT))).toBe(join(root, "eval", "local", "golden.draft.toml"));
  });

  it("refuses versioned folders inside the repository", () => {
    for (const out of ["golden.draft.toml", "eval/golden.draft.toml", "fixtures/golden.draft.toml", "eval/localx/golden.draft.toml", "eval/local"]) {
      expect(() => assertSafeOut(join(root, out)), out).toThrow(refused);
    }
  });

  it("refuses a path that escapes eval/local/ back into the repository", () => {
    expect(() => assertSafeOut(join(root, "eval", "local", "..", "..", "specs", "golden.draft.toml"))).toThrow(refused);
  });

  it("accepts subfolders of eval/local/ and paths outside the repository", () => {
    expect(assertSafeOut(join(root, "eval", "local", "v0", "draft.toml"))).toBe(join(root, "eval", "local", "v0", "draft.toml"));
    const outside = join(tmpdir(), "omt-draft-outside.toml");
    expect(assertSafeOut(outside)).toBe(resolve(outside));
  });
});
