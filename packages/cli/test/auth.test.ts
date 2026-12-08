import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { memoryKeyring, type ExecFn, type KeyringStore } from "@oh-my-tools/source-github/credentials";
import { run, type CliDeps } from "../src/run.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-auth-"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function captureIo() {
  let out = "";
  let err = "";
  return {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
    out: () => out,
    err: () => err,
  };
}

const ghWithToken =
  (token: string): ExecFn =>
  async () => ({ stdout: `${token}\n` });

const ghMissing: ExecFn = async () => {
  throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
};

/** Fake GitHub: `GET /user` answers `octo` with the given scope header, only for the expected token. */
function githubFetch(expectedToken: string, scopes?: string) {
  const methods: string[] = [];
  const fetch = async (_input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    methods.push(init?.method ?? "GET");
    const auth = new Headers(init?.headers).get("authorization");
    if (auth !== `token ${expectedToken}`) {
      return new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401, headers: { "content-type": "application/json" } });
    }
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (scopes !== undefined) headers["x-oauth-scopes"] = scopes;
    return new Response(JSON.stringify({ login: "octo" }), { status: 200, headers });
  };
  return { fetch, methods };
}

function deps(exec: ExecFn, keyring: KeyringStore, fetch: typeof globalThis.fetch, secret?: string): CliDeps {
  return {
    env: { OMT_DATA_DIR: dataDir },
    github: { exec, keyring, fetch },
    ...(secret === undefined ? {} : { readSecret: async () => secret }),
  };
}

describe("AC-001: gh session reused, read-only notice, scope warning, token never shown", () => {
  it("omt auth status shows account, source gh, read-only notice and a write-scope warning", async () => {
    const io = captureIo();
    const github = githubFetch("gho_TESTE", "repo, workflow");

    const code = await run(["auth", "status"], io, deps(ghWithToken("gho_TESTE"), memoryKeyring(), github.fetch));

    expect(code).toBe(0);
    expect(io.out()).toContain("octo");
    expect(io.out()).toContain("GitHub CLI (gh)");
    expect(io.out()).toContain("only makes read requests");
    expect(io.out()).toContain("repo, workflow");
    expect(io.out()).toContain("omt auth login --with-token");
    expect(io.out() + io.err()).not.toContain("gho_TESTE");
    expect(readdirSync(dataDir)).toEqual([]);
    expect(github.methods).toEqual(["GET"]);
  });

  it("--json gives the same facts without the token", async () => {
    const io = captureIo();
    const github = githubFetch("gho_TESTE", "repo, workflow, read:org");

    const code = await run(["auth", "status", "--json"], io, deps(ghWithToken("gho_TESTE"), memoryKeyring(), github.fetch));

    expect(code).toBe(0);
    expect(JSON.parse(io.out())).toEqual({
      account: "octo",
      source: "gh",
      readOnly: true,
      scopes: ["repo", "workflow", "read:org"],
      writeScopes: ["repo", "workflow"],
    });
    expect(io.out() + io.err()).not.toContain("gho_TESTE");
  });

  it("a fine-grained token without scope header gets no warning", async () => {
    const io = captureIo();
    const code = await run(["auth", "status"], io, deps(ghWithToken("gho_TESTE"), memoryKeyring(), githubFetch("gho_TESTE").fetch));
    expect(code).toBe(0);
    expect(io.out()).not.toContain("Warning");
  });
});

describe("AC-002: without gh, a read-only token goes to the OS vault", () => {
  it("login stores the token under github:<login>; status shows keyring; logout removes it", async () => {
    const keyring = memoryKeyring();
    const github = githubFetch("github_pat_TESTE");

    const login = captureIo();
    expect(await run(["auth", "login", "--with-token"], login, deps(ghMissing, keyring, github.fetch, "github_pat_TESTE\n"))).toBe(0);
    expect(keyring.list()).toEqual([{ account: "github:octo", secret: "github_pat_TESTE" }]);
    expect(login.out()).toContain("octo");

    const status = captureIo();
    expect(await run(["auth", "status"], status, deps(ghMissing, keyring, github.fetch))).toBe(0);
    expect(status.out()).toContain("octo");
    expect(status.out()).toContain("system credential vault");

    const logout = captureIo();
    expect(await run(["auth", "logout"], logout, deps(ghMissing, keyring, github.fetch))).toBe(0);
    expect(keyring.list()).toEqual([]);

    for (const io of [login, status, logout]) expect(io.out() + io.err()).not.toContain("github_pat_TESTE");
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("a token GitHub rejects is not stored", async () => {
    const keyring = memoryKeyring();
    const io = captureIo();
    const code = await run(["auth", "login", "--with-token"], io, deps(ghMissing, keyring, githubFetch("other").fetch, "github_pat_BAD"));
    expect(code).not.toBe(0);
    expect(keyring.list()).toEqual([]);
    expect(io.out() + io.err()).not.toContain("github_pat_BAD");
  });

  it("login without --with-token explains how to create a read-only token and stores nothing", async () => {
    const keyring = memoryKeyring();
    const io = captureIo();
    const code = await run(["auth", "login"], io, deps(ghMissing, keyring, githubFetch("x").fetch));
    expect(code).toBe(2);
    expect(io.err()).toContain("--with-token");
    expect(keyring.list()).toEqual([]);
  });

  it("status with no credential at all exits non-zero and says how to fix it", async () => {
    const io = captureIo();
    const code = await run(["auth", "status"], io, deps(ghMissing, memoryKeyring(), githubFetch("x").fetch));
    expect(code).not.toBe(0);
    expect(io.err()).toContain("gh auth login");
    expect(io.err()).toContain("omt auth login --with-token");
  });
});
