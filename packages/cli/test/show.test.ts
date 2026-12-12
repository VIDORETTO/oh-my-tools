import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createCatalog } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";
import { run, type CliIo } from "../src/run.ts";

// The throttling plugin spaces GraphQL calls at least 1 s apart, the fake included (FD-003).
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

let dataDir: string;
let manifestSha: string;
let headOid: string;

/** One fictional account synced once: a toolkit with a cli and a plain folder, and an owned repository. */
beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-show-"));
  const fake = new FakeGitHub("ana");
  fake.addRepo("ana/kit-box", {
    files: {
      "tools/pdf-x/package.json": JSON.stringify({ name: "pdf-x", description: "Extract PDF text.", bin: { "pdf-x": "cli.js" } }),
      "tools/pdf-x/cli.js": "console.log('pdf');\n",
      "tools/notes/README.md": "# notes\n\nPlain notes, nothing to install.\n",
    },
  });
  fake.addRepo("ana/pdf-extract", { description: "Extract tables from PDF.", isArchived: true });
  const source = createGitHubSource(createGitHubClient({ token: "test-token", fetch: fake.fetch }));
  await createCatalog({ dataDir, sources: [source], config: { toolkits: ["ana/kit-box"] } }).sync();

  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    const repo = db.prepare("SELECT node_id, head_oid FROM repositories WHERE full_name = 'ana/kit-box'").get() as { node_id: string; head_oid: string };
    headOid = repo.head_oid;
    const tree = await source.listTree({ nodeId: repo.node_id, owner: "ana", name: "kit-box" }, headOid);
    if (tree.notModified) throw new Error("expected a tree");
    manifestSha = tree.entries.find((entry) => entry.path === "tools/pdf-x/package.json")!.sha;
  } finally {
    db.close();
  }
});

afterAll(() => {
  rmSync(dataDir, { recursive: true, force: true });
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

async function omt(...argv: string[]) {
  const io = captureIo();
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out: io.out(), err: io.err() };
}

describe("omt show", () => {
  it("summary (default): name, kind, origin, id and summary, without usage or card", async () => {
    const { code, out } = await omt("show", "gh:ana/kit-box#tools/pdf-x");
    expect(code).toBe(0);
    expect(out).toBe("pdf-x  [cli, toolkit, T2]\nid: gh:ana/kit-box#tools/pdf-x\n\nExtract PDF text.\n");
  });

  it("AC-033: --usage prints install and run commands from package.json, each with file@sha", async () => {
    const { code, out } = await omt("show", "gh:ana/kit-box#tools/pdf-x", "--usage");
    expect(code).toBe(0);
    expect(out).toContain(`install:\n  npm i -g pdf-x    (package.json@${manifestSha})\n`);
    expect(out).toContain(`run:\n  npx pdf-x    (package.json@${manifestSha})\n`);
    expect(out).not.toContain("provenance:");
  });

  it("--usage without a manifest says no instructions were detected", async () => {
    const { code, out } = await omt("show", "gh:ana/kit-box#tools/notes", "--usage");
    expect(code).toBe(0);
    expect(out).toContain("No install or run instructions detected in the manifests.\n");
  });

  it("--json gives the same content structured, at each level", async () => {
    const usage = JSON.parse((await omt("show", "gh:ana/kit-box#tools/pdf-x", "--usage", "--json")).out);
    expect(usage).toMatchObject({ level: "usage", id: "gh:ana/kit-box#tools/pdf-x", kind: "cli", origin: "toolkit", tier: "T2", summary: "Extract PDF text." });
    expect(usage.usage.install).toEqual([{ command: "npm i -g pdf-x", evidence: { file: "package.json", sha: manifestSha } }]);
    expect(usage.usage.run).toEqual([{ command: "npx pdf-x", evidence: { file: "package.json", sha: manifestSha } }]);
    expect(usage).not.toHaveProperty("card");

    const full = JSON.parse((await omt("show", "gh:ana/kit-box#tools/pdf-x", "--full", "--json")).out);
    expect(full).toMatchObject({ level: "full", provenance: { source: "github", tier: "T2", sha: headOid }, card: { path: "tools/pdf-x" } });
    expect(full.usage).toEqual(usage.usage);
  });

  it("AC-034: --full prints provenance (source, tier, sha, extractedAt), the flags and the card", async () => {
    const { code, out } = await omt("show", "gh:ana/pdf-extract#", "--full");
    expect(code).toBe(0);
    expect(out).toMatch(/provenance:\n {2}source: github\n {2}tier: T1\n {2}sha: [0-9a-f]+\n {2}extractedAt: \d{4}-\d{2}-\d{2}T[^\n]+\n/);
    expect(out).toContain("flags: archived\n");
    expect(out).toContain('"fullName": "ana/pdf-extract"');
  });

  it("AC-035: an unknown id exits non-zero and suggests close ids, in text and JSON", async () => {
    const text = await omt("show", "gh:ana/pdf-extrat#");
    expect(text.code).toBe(1);
    expect(text.out).toBe("");
    expect(text.err).toBe("error: No capability has the id gh:ana/pdf-extrat#. Did you mean gh:ana/pdf-extract#?\n");

    const json = await omt("show", "gh:ana/pdf-extrat#", "--json");
    expect(json.code).toBe(1);
    expect(JSON.parse(json.out)).toEqual({
      error: {
        code: "capability_not_found",
        message: "No capability has the id gh:ana/pdf-extrat#. Did you mean gh:ana/pdf-extract#?",
        hint: "Search with `omt find <goal>` to get valid ids.",
        suggestions: ["gh:ana/pdf-extract#"],
      },
    });
  });

  it("--usage with --full is a usage error (exit 2)", async () => {
    const { code, err } = await omt("show", "gh:ana/kit-box#tools/pdf-x", "--usage", "--full");
    expect(code).toBe(2);
    expect(err).toContain("use either --usage or --full");
  });
});
