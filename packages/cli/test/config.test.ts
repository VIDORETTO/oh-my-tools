import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FindResultSchema, loadConfig } from "@oh-my-tools/core";
import { DEFAULT, scriptedPrompter } from "../src/prompter.ts";
import { run, type CliDeps } from "../src/run.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-config-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

async function omt(...argv: string[]) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out, err };
}

async function origins(goal: string): Promise<string[]> {
  const { code, out } = await omt("find", goal, "--json", "--limit", "50");
  expect(code).toBe(0);
  return FindResultSchema.parse(JSON.parse(out)).items.map((item) => item.origin);
}

function rowCount(): number {
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    return (db.prepare("SELECT count(*) AS n FROM capabilities").get() as { n: number }).n;
  } finally {
    db.close();
  }
}

describe("omt config sources (AC-004: off hides, on brings back, nothing deleted)", () => {
  it("--disable starred hides starred capabilities from find; --enable brings them back without a sync", async () => {
    expect(await origins("pdf")).toContain("starred");
    const rows = rowCount();
    const indexBefore = statSync(join(dataDir, "index.db")).mtimeMs;

    const off = await omt("config", "sources", "--disable", "starred");
    expect(off.code).toBe(0);
    expect(off.out).toContain("only hidden");
    const hidden = await origins("pdf");
    expect(hidden).not.toContain("starred");
    expect(hidden).toContain("toolkit");
    expect(rowCount()).toBe(rows);

    const on = await omt("config", "sources", "--enable", "starred");
    expect(on.code).toBe(0);
    expect(await origins("pdf")).toContain("starred");
    expect(rowCount()).toBe(rows);
    // No sync ran: index.db was never rewritten.
    expect(statSync(join(dataDir, "index.db")).mtimeMs).toBe(indexBefore);
  });

  it("an unknown source is a usage error (exit 2) and the file is not written", async () => {
    const result = await omt("config", "sources", "--disable", "local-folders");
    expect(result.code).toBe(2);
    expect(result.err).toContain("unknown source");
    expect(loadConfig(join(dataDir, "config.toml"))).toBeNull();
  });
});

describe("omt config: every choice can be read and undone (FR-007)", () => {
  it("shows the current choices, with the recommended defaults before any setup", async () => {
    const { code, out } = await omt("config");
    expect(code).toBe(0);
    expect(out).toContain("on   My GitHub repositories (owned)");
    expect(out).toContain("on   Repositories I starred (starred)");
    expect(out).toContain("Toolkits: none");

    const json = JSON.parse((await omt("config", "--json")).out);
    expect(json).toEqual({ sources: { owned: true, starred: true }, toolkits: [], forks: { countAsOwned: "when_ahead" } });
  });

  it("toolkits --add / --remove keep one entry per repository; forks changes the policy; the file stays readable TOML", async () => {
    expect((await omt("config", "toolkits", "--add", "octo/skills", "--add", "OCTO/Skills", "--add", "https://github.com/octo/prompts")).code).toBe(0);
    expect(loadConfig(join(dataDir, "config.toml"))?.toolkits).toEqual(["octo/skills", "octo/prompts"]);

    expect((await omt("config", "toolkits", "--remove", "Octo/Skills")).code).toBe(0);
    expect(loadConfig(join(dataDir, "config.toml"))?.toolkits).toEqual(["octo/prompts"]);

    expect((await omt("config", "forks", "never")).code).toBe(0);
    expect(loadConfig(join(dataDir, "config.toml"))?.forks.countAsOwned).toBe("never");
    expect((await omt("config", "forks", "sometimes")).code).toBe(2);

    const text = readFileSync(join(dataDir, "config.toml"), "utf8");
    expect(text).toContain('toolkits = ["octo/prompts"]');
    expect(text).toContain('count_as_owned = "never"');
    expect(text).toContain("# ");

    const bad = await omt("config", "toolkits", "--add", "not a repo");
    expect(bad.code).toBe(2);
  });

  it("a broken config.toml is reported with the file and the field, and find says how to fix it", async () => {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(dataDir, "config.toml"), 'toolkits = "octo/skills"\n');
    const result = await omt("find", "pdf");
    expect(result.code).toBe(1);
    expect(result.err).toContain("toolkits");
    expect(result.err).toContain("omt init");
  });
});

/** Stand-in for the embeddings package: nothing is downloaded in tests. */
function fakeModels(state: { installed: boolean; fail?: boolean }) {
  return {
    info: vi.fn(async () => ({
      name: "blink-multilingual-64M-int8",
      origin: "https://huggingface.co/minishlab/blink-multilingual-64M-int8",
      license: "MIT",
      bytes: 75_647_974,
      installed: state.installed,
    })),
    download: vi.fn(async () => {
      if (state.fail) throw new Error("connection reset");
      state.installed = true;
    }),
  };
}

async function omtWith(argv: string[], deps: Partial<CliDeps>) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir }, ...deps });
  return { code, out, err };
}

describe("omt config search (FD-024): vectors on/off and the model download after init", () => {
  const vectors = () => loadConfig(join(dataDir, "config.toml"))?.index;

  it("--off writes [index] vectors = false and --on writes true, without downloading", async () => {
    const models = fakeModels({ installed: false });
    expect((await omtWith(["config", "search", "--off"], { models })).code).toBe(0);
    expect(vectors()).toEqual({ vectors: false });
    expect(readFileSync(join(dataDir, "config.toml"), "utf8")).toContain("vectors = false");
    expect((await omtWith(["config", "search", "--on"], { models })).code).toBe(0);
    expect(vectors()).toEqual({ vectors: true });
    expect(models.download).not.toHaveBeenCalled();
    expect((await omtWith(["config", "search", "--on", "--off"], { models })).code).toBe(2);
  });

  it("without flags it reports the state and how to get the model; config shows the line", async () => {
    const models = fakeModels({ installed: false });
    const { code, out } = await omtWith(["config", "search"], { models });
    expect(code).toBe(0);
    expect(out).toContain("Search by meaning: on");
    expect(out).toContain("omt config search --download");
    expect(models.download).not.toHaveBeenCalled();
    await omt("config", "search", "--off");
    expect((await omt("config")).out).toContain("Search by meaning: off");
  });

  it("--download asks with size, origin and license, then downloads on yes", async () => {
    const models = fakeModels({ installed: false });
    const prompter = scriptedPrompter([DEFAULT]);
    const { code } = await omtWith(["config", "search", "--download"], { models, prompter });
    expect(code).toBe(0);
    expect(models.download).toHaveBeenCalledTimes(1);
    expect(prompter.questions[0]?.message).toMatch(/76 MB, from https:\/\/huggingface\.co\/.*, MIT license/);
    expect(prompter.transcript.join("\n")).toContain("The search model is ready");
  });

  it("declining keeps search by words: nothing downloaded, exit 0", async () => {
    const models = fakeModels({ installed: false });
    const { code } = await omtWith(["config", "search", "--download"], { models, prompter: scriptedPrompter([false]) });
    expect(code).toBe(0);
    expect(models.download).not.toHaveBeenCalled();
  });

  it("--download --yes prints the consent text and downloads; a failed download exits 1 and says search stays by words", async () => {
    const ok = fakeModels({ installed: false });
    const done = await omtWith(["config", "search", "--download", "--yes"], { models: ok });
    expect(done.code).toBe(0);
    expect(done.out).toMatch(/76 MB, from https:\/\/huggingface\.co\/.*, MIT license/);
    expect(ok.download).toHaveBeenCalledTimes(1);

    const bad = fakeModels({ installed: false, fail: true });
    const failed = await omtWith(["config", "search", "--download", "--yes"], { models: bad });
    expect(failed.code).toBe(1);
    expect(failed.out).toContain("searches by words only");
  });

  it("an already installed model is not downloaded again", async () => {
    const models = fakeModels({ installed: true });
    const { code, out } = await omtWith(["config", "search", "--download", "--yes"], { models });
    expect(code).toBe(0);
    expect(out).toContain("already on this computer");
    expect(models.download).not.toHaveBeenCalled();
  });
});
