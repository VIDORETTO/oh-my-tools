import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "smol-toml";
import { FindResultSchema, loadConfig } from "@oh-my-tools/core";
import { memoryKeyring, type ExecFn } from "@oh-my-tools/source-github/credentials";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";
import { DEFAULT, scriptedPrompter, type ScriptedAnswer } from "../src/prompter.ts";
import { run, type CliDeps } from "../src/run.ts";

// The first sync goes through the real throttled client (1 s between GraphQL calls).
vi.setConfig({ testTimeout: 30_000 });

const TOKEN = "gho_INIT_SECRET_0123456789";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-init-"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

const ghWithToken: ExecFn = async () => ({ stdout: `${TOKEN}\n` });
const ghMissing: ExecFn = async () => {
  throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
};

/** `GET /user` as `octo`, with the given OAuth scopes. */
function userFetch(scopes: string): typeof globalThis.fetch {
  return async () => new Response(JSON.stringify({ login: "octo" }), { status: 200, headers: { "content-type": "application/json", "x-oauth-scopes": scopes } });
}

async function omt(argv: string[], deps: Partial<CliDeps>) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir }, ...deps });
  return { code, out, err };
}

async function init(answers: readonly ScriptedAnswer[], github: CliDeps["github"]) {
  const prompter = scriptedPrompter(answers);
  const result = await omt(["init"], { prompter, github: { keyring: memoryKeyring(), ...github } });
  return { ...result, prompter };
}

/** Every file in the data dir, as text. */
function dataFiles(): string {
  return readdirSync(dataDir)
    .filter((name) => !name.startsWith("index.db"))
    .map((name) => readFileSync(join(dataDir, name), "utf8"))
    .join("\n");
}

describe("omt init (US-001)", () => {
  it("AC-001: reuses the gh session without asking for a token, says it only reads, warns about write scopes; the token is shown and stored nowhere", async () => {
    // keep the sign-in, sources, toolkits, forks: recommended; first sync: no.
    const { code, out, err, prompter } = await init([DEFAULT, DEFAULT, DEFAULT, DEFAULT, false], { exec: ghWithToken, fetch: userFetch("repo, workflow, read:org") });

    expect(code).toBe(0);
    const seen = prompter.transcript.join("\n");
    expect(seen).toContain("Signed in to GitHub as octo");
    expect(seen).toContain("only makes read requests");
    expect(seen).toContain("also allows changes (repo, workflow)");
    expect(prompter.questions[0]).toMatchObject({ kind: "confirm", initial: true });
    expect(prompter.questions.some((q) => /token/i.test(q.message) && q.kind === "text")).toBe(false);
    for (const text of [seen, out, err, dataFiles()]) expect(text).not.toContain(TOKEN);
  });

  it("AC-003: plain-language questions with the recommended answer visible, only sources with an adapter, readable TOML", async () => {
    // A read-only credential asks nothing about scopes: sources, toolkits, forks, then the first sync (no).
    const { code, prompter } = await init([DEFAULT, DEFAULT, DEFAULT, false], { exec: ghWithToken, fetch: userFetch("read:org") });
    expect(code).toBe(0);
    expect(prompter.questions.map((q) => q.kind)).toEqual(["multiselect", "text", "select", "confirm"]);
    const sources = prompter.questions.find((q) => q.kind === "multiselect");
    expect(sources?.options).toEqual([
      "My GitHub repositories (the repositories in your account, including forks)",
      "Repositories I starred (other people's projects you marked with a star)",
    ]);
    expect(sources?.initial).toEqual(["owned", "starred"]);
    expect(sources?.message).toContain("recommended");
    expect(prompter.transcript.join("\n")).not.toMatch(/folder|catalog of|marketplace/i);

    const toolkit = prompter.questions.find((q) => q.kind === "text");
    expect(toolkit?.message).toContain("Leave it empty if you have none");
    expect(toolkit?.initial).toBe("");

    const forks = prompter.questions.find((q) => q.kind === "select");
    expect(forks?.initial).toBe("when_ahead");
    expect(forks?.options?.[0]).toContain("(recommended)");
  });

  it("AC-003: the saved file is commented TOML a person can read and edit", async () => {
    const { code } = await init([DEFAULT, DEFAULT, "octo/skills", DEFAULT, false], { exec: ghWithToken, fetch: userFetch("repo") });
    expect(code).toBe(0);
    const text = readFileSync(join(dataDir, "config.toml"), "utf8");
    expect(text).toMatch(/^# /m);
    expect(parse(text)).toEqual({ toolkits: ["octo/skills"], sources: { owned: true, starred: true }, forks: { count_as_owned: "when_ahead" } });
  });

  it("AC-005: answering 'no toolkit' still syncs and finds, with no message about a missing toolkit", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/gif-maker", { description: "Record the screen and make a GIF." });
    fake.star("someone/pdf-tool", { description: "Merge PDF files." });
    // A few more documents: with only two, BM25 gives a term found in one of them no weight.
    fake.addRepo("ana/notes", { description: "Plain text notes." });
    fake.star("someone/json-fmt", { description: "Format JSON." });
    fake.star("someone/http-get", { description: "Send HTTP requests." });

    // sources: default; toolkits: none; forks: default; first sync: yes (the fake answers /user without scopes).
    const { code, out, err, prompter } = await init([DEFAULT, "", DEFAULT, true], { exec: ghWithToken, fetch: fake.fetch });
    expect(err).toBe("");
    expect(code).toBe(0);
    expect(out).toContain("Synced 5 repositories");
    expect(loadConfig(join(dataDir, "config.toml"))?.toolkits).toEqual([]);

    const find = await omt(["find", "gif", "--json"], {});
    expect(find.code).toBe(0);
    expect(FindResultSchema.parse(JSON.parse(find.out)).items.map((i) => i.name)).toContain("gif-maker");
    for (const text of [out, err, find.out, find.err, prompter.transcript.join("\n")]) expect(text).not.toMatch(/toolkit.*(missing|not found|error)/i);
  });

  it("AC-006: a second init shows the current choices as the defaults and duplicates nothing", async () => {
    const first = await init([DEFAULT, ["owned"], "octo/skills, Octo/Skills, octo/prompts", "never", false], { exec: ghWithToken, fetch: userFetch("repo") });
    expect(first.code).toBe(0);
    expect(first.prompter.transcript.join("\n")).toContain("Setting up oh-my-tools");

    const second = await init([DEFAULT, DEFAULT, DEFAULT, DEFAULT, false], { exec: ghWithToken, fetch: userFetch("repo") });
    expect(second.code).toBe(0);
    expect(second.prompter.transcript.join("\n")).toContain("already set up");
    expect(second.prompter.questions.find((q) => q.kind === "multiselect")?.initial).toEqual(["owned"]);
    expect(second.prompter.questions.find((q) => q.kind === "text")?.initial).toBe("octo/skills, octo/prompts");
    expect(second.prompter.questions.find((q) => q.kind === "select")?.initial).toBe("never");

    const text = readFileSync(join(dataDir, "config.toml"), "utf8");
    expect(text.match(/octo\/skills/gi)).toHaveLength(1);
    expect(loadConfig(join(dataDir, "config.toml"))).toEqual({ sources: { owned: true, starred: false }, toolkits: ["octo/skills", "octo/prompts"], forks: { countAsOwned: "never" } });
  });

  it("a toolkit answer that is not owner/repo is skipped with a plain explanation", async () => {
    const { code, prompter } = await init([DEFAULT, DEFAULT, "my skills, octo/skills", DEFAULT, false], { exec: ghWithToken, fetch: userFetch("repo") });
    expect(code).toBe(0);
    expect(prompter.transcript.join("\n")).toContain('Skipped "my", "skills"');
    expect(loadConfig(join(dataDir, "config.toml"))?.toolkits).toEqual(["octo/skills"]);
  });

  it("--yes accepts the recommended answers without asking; not signed in, it explains how and skips the sync", async () => {
    const { code, out, err } = await omt(["init", "--yes"], { github: { exec: ghMissing, keyring: memoryKeyring() } });
    expect(err).toBe("");
    expect(code).toBe(0);
    expect(out).toContain("not signed in to GitHub yet");
    expect(out).toContain("gh auth login");
    expect(out).not.toContain("Read your repositories now?");
    expect(loadConfig(join(dataDir, "config.toml"))).toEqual({ sources: { owned: true, starred: true }, toolkits: [], forks: { countAsOwned: "when_ahead" } });
  });
});
