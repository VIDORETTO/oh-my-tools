import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalog, createPreferenceStore, FindResultSchema, resolveProject } from "@oh-my-tools/core";
import { run, type CliIo } from "../src/run.ts";
import { loadCatalogWithPdfTools, PDF_MERGE_ID, PDF_TOOLS_ID } from "../../core/test/fixtures/pdf-tools.ts";

let dir: string;
let dataDir: string;
let repo: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "omt-cli-prefs-"));
  dataDir = join(dir, "data");
  repo = join(dir, "repo");
  mkdirSync(repo);
  loadCatalogWithPdfTools(join(dataDir, "index.db"));
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["remote", "add", "origin", "https://github.com/empresa/app.git"], { cwd: repo });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function captureIo(): CliIo & { out: () => string; err: () => string } {
  let out = "";
  let err = "";
  return {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
    out: () => out,
    err: () => err,
  };
}

/** Runs `omt` in `cwd` (outside any repository by default) against the temporary data dir. */
async function omt(args: string[], cwd = dir) {
  const io = captureIo();
  const code = await run(args, io, { env: { OMT_DATA_DIR: dataDir }, cwd });
  return { code, out: io.out(), err: io.err() };
}

const auditActions = () =>
  (existsSync(join(dataDir, "logs", "audit.jsonl")) ? readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8").trim().split("\n") : []).map((line) => (JSON.parse(line) as { action: string }).action);

describe("omt prefs", () => {
  it("AC-010: list --json equals the store's list, add and rm each audit one line", async () => {
    const added = await omt(["prefs", "add", "boost", "--origin", "owned", "--topic", "pdf", "--statement", "Prefiro meus PDFs", "--json"]);
    expect(added.code).toBe(0);
    const { preference } = JSON.parse(added.out) as { preference: { id: string; scope: string; target: unknown; created_by: string } };
    expect(preference).toMatchObject({ id: "p-001", scope: "global", target: { origin: "owned", topic: "pdf" }, created_by: "omt-cli" });

    await omt(["prefs", "add", "block", "--capability", PDF_MERGE_ID]);
    const listed = await omt(["prefs", "list", "--json"]);
    expect(listed.code).toBe(0);
    expect(JSON.parse(listed.out)).toEqual(JSON.parse(JSON.stringify(createPreferenceStore({ dataDir }).list())));
    expect(JSON.parse(listed.out)).toHaveLength(2);

    const removed = await omt(["prefs", "rm", "p-001", "--json"]);
    expect(removed.code).toBe(0);
    expect(JSON.parse(removed.out)).toMatchObject({ removed: { id: "p-001" } });
    expect(auditActions()).toEqual(["preferences.add", "preferences.add", "preferences.remove"]);
  });

  it("text output: one line per preference, then a friendly empty message", async () => {
    expect((await omt(["prefs", "list"])).out).toBe("No preferences.\n");
    const added = await omt(["prefs", "add", "boost", "--origin", "owned", "--weight", "1.4"]);
    expect(added.out).toBe("Added p-001 [global] boost origin=owned x1.4\n");
    expect((await omt(["prefs", "list"])).out).toBe("p-001 [global] boost origin=owned x1.4\n");
    expect((await omt(["prefs", "rm", "p-001"])).out).toBe("Removed p-001 [global] boost origin=owned x1.4\n");
  });

  it("AC-006 end to end: a boost added by the CLI changes `omt find --json`", async () => {
    const goal = ["find", "merge pdf", "--json"];
    const before = FindResultSchema.parse(JSON.parse((await omt(goal)).out));
    expect(before.items[0]!.id).toBe(PDF_MERGE_ID);
    await omt(["prefs", "add", "boost", "--origin", "owned", "--topic", "pdf"]);
    const after = FindResultSchema.parse(JSON.parse((await omt(goal)).out));
    expect(after.items[0]!.id).toBe(PDF_TOOLS_ID);
    expect(after.items[0]!.why.some((line) => line.startsWith("pref:p-001 "))).toBe(true);
    // and the library gives the same answer
    expect(JSON.parse(JSON.stringify(await createCatalog({ dataDir, embedder: null }).find({ goal: "merge pdf" })))).toEqual(after);
  });

  it("AC-007: --scope project writes into the repository and only applies there", async () => {
    const added = await omt(["prefs", "add", "rule", "--effect", "only", "--origin", "owned", "--scope", "project", "--json"], repo);
    expect(added.code).toBe(0);
    expect(JSON.parse(added.out).preference.scope).toBe(`project:${resolveProject(repo)!.id}`);
    expect(readFileSync(join(repo, ".oh-my-tools", "preferences.toml"), "utf8")).toContain('effect = "only"');

    const inside = FindResultSchema.parse(JSON.parse((await omt(["find", "merge pdf", "--json"], repo)).out));
    expect(new Set(inside.items.map((i) => i.origin))).toEqual(new Set(["owned"]));
    const outside = FindResultSchema.parse(JSON.parse((await omt(["find", "merge pdf", "--json"])).out));
    expect(outside.items.map((i) => i.origin)).toContain("starred");
    expect((await omt(["prefs", "list"])).out).toBe("No preferences.\n");
  });

  it("AC-009: a conflict is refused with preference_conflict naming the existing one; explain shows the winner across scopes", async () => {
    await omt(["prefs", "add", "boost", "--origin", "starred"]);
    const clash = await omt(["prefs", "add", "rule", "--effect", "exclude", "--origin", "starred", "--json"]);
    expect(clash.code).toBe(1);
    const { error } = JSON.parse(clash.out) as { error: { code: string; message: string; hint: string } };
    expect(error.code).toBe("preference_conflict");
    expect(error.message).toContain("p-001");
    expect(error.hint).toBe("omt prefs rm p-001");

    const second = await omt(["prefs", "add", "rule", "--effect", "exclude", "--origin", "starred", "--scope", "project", "--json"], repo);
    expect(second.code).toBe(0);
    expect(JSON.parse(second.out).overlaps.map((p: { id: string }) => p.id)).toEqual(["p-001"]);
    const explained = JSON.parse((await omt(["prefs", "explain", "--json"], repo)).out) as { preference: { id: string }; status: string; overriddenBy?: string }[];
    expect(explained.map((e) => [e.preference.id, e.status, e.overriddenBy])).toEqual([
      ["p-001", "overridden", "p-002"],
      ["p-002", "active", undefined],
    ]);
    const text = await omt(["prefs", "explain", "p-001"], repo);
    expect(text.out).toContain("overridden: p-002 (project) wins over global for the same target");
  });

  it("AC-011: invalid input exits 1 with preference_invalid and leaves the file alone", async () => {
    await omt(["prefs", "add", "boost", "--origin", "owned"]);
    const file = join(dataDir, "preferences.toml");
    const before = readFileSync(file, "utf8");
    const cases: string[][] = [
      ["prefs", "add", "teleport", "--origin", "owned"],
      ["prefs", "add", "boost", "--origin", "mine"],
      ["prefs", "add", "boost"],
      ["prefs", "add", "block", "--capability", "gh:nope/nope#"],
      ["prefs", "add", "boost", "--origin", "starred", "--scope", "project"],
      ["prefs", "add", "boost", "--origin", "starred", "--scope", "session"],
      ["prefs", "add", "boost", "--origin", "starred", "--weight", "7"],
      ["prefs", "rm", "p-099"],
    ];
    for (const args of cases) {
      const result = await omt([...args, "--json"]);
      expect(result.code, args.join(" ")).toBe(1);
      expect(JSON.parse(result.out).error.code, args.join(" ")).toBe("preference_invalid");
    }
    expect(readFileSync(file, "utf8")).toBe(before);
    const text = await omt(["prefs", "add", "teleport"]);
    expect(text.code).toBe(1);
    expect(text.err).toMatch(/^error: Unknown preference kind "teleport"/);
  });

  it("block stores the capability's canonical id", async () => {
    const result = await omt(["prefs", "add", "block", "--capability", PDF_MERGE_ID, "--json"]);
    expect(JSON.parse(result.out).preference.target).toEqual({ capability: PDF_MERGE_ID });
  });

  it("a bad --scope on list is a usage error", async () => {
    const result = await omt(["prefs", "list", "--scope", "planet"]);
    expect(result.code).toBe(2);
    expect(result.err).toContain("--scope must be");
  });
});
