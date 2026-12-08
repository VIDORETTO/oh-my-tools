import { describe, expect, it } from "vitest";
import { OmtError } from "@oh-my-tools/core";
import { createGitHubClient, inspectCredential } from "@oh-my-tools/source-github/client";
import {
  ghCredentialProvider,
  keyringCredentialProvider,
  memoryKeyring,
  resolveCredential,
  writeScopes,
} from "@oh-my-tools/source-github/credentials";

const failingExec = async (): Promise<{ stdout: string }> => {
  throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
};

function userFetch(status: number, headers: Record<string, string> = {}) {
  const seen: Headers[] = [];
  const fetch = async (_input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    seen.push(new Headers(init?.headers));
    const body = status === 200 ? { login: "octo" } : { message: "Bad credentials" };
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  };
  return { fetch, seen };
}

describe("gh credential provider", () => {
  it("reuses the gh session token via `gh auth token`", async () => {
    const calls: string[][] = [];
    const provider = ghCredentialProvider({
      exec: async (command, args) => {
        calls.push([command, ...args]);
        return { stdout: "gho_TESTE\n" };
      },
    });

    expect(await provider.get()).toEqual({ token: "gho_TESTE", source: "gh" });
    expect(calls).toEqual([["gh", "auth", "token", "--hostname", "github.com"]]);
  });

  it("returns null when gh is missing, fails or prints nothing", async () => {
    expect(await ghCredentialProvider({ exec: failingExec }).get()).toBeNull();
    expect(await ghCredentialProvider({ exec: async () => ({ stdout: "  \n" }) }).get()).toBeNull();
  });
});

describe("keyring credential provider", () => {
  it("finds a github:<login> entry under the oh-my-tools service", async () => {
    const keyring = memoryKeyring();
    keyring.set("github:octo", "github_pat_TESTE");

    expect(await keyringCredentialProvider(keyring).get()).toEqual({
      token: "github_pat_TESTE",
      source: "keyring",
      account: "octo",
    });
  });

  it("returns null when the vault has no GitHub entry", async () => {
    expect(await keyringCredentialProvider(memoryKeyring()).get()).toBeNull();
  });
});

describe("resolveCredential order: gh, then keyring", () => {
  it("prefers gh when both exist", async () => {
    const keyring = memoryKeyring();
    keyring.set("github:octo", "github_pat_TESTE");
    const gh = ghCredentialProvider({ exec: async () => ({ stdout: "gho_TESTE" }) });

    expect((await resolveCredential([gh, keyringCredentialProvider(keyring)]))?.source).toBe("gh");
  });

  it("falls back to the keyring when gh is unavailable", async () => {
    const keyring = memoryKeyring();
    keyring.set("github:octo", "github_pat_TESTE");
    const gh = ghCredentialProvider({ exec: failingExec });

    expect((await resolveCredential([gh, keyringCredentialProvider(keyring)]))?.source).toBe("keyring");
    expect(await resolveCredential([gh, keyringCredentialProvider(memoryKeyring())])).toBeNull();
  });
});

describe("inspectCredential (AC-001 scope warning)", () => {
  it("reads the account and flags write scopes from x-oauth-scopes", async () => {
    const spy = userFetch(200, { "x-oauth-scopes": "repo, workflow, read:org" });
    const client = createGitHubClient({ token: "gho_TESTE", fetch: spy.fetch });

    expect(await inspectCredential(client)).toEqual({
      login: "octo",
      scopes: ["repo", "workflow", "read:org"],
      writeScopes: ["repo", "workflow"],
    });
    expect(spy.seen[0]?.get("authorization")).toBe("token gho_TESTE");
  });

  it("fine-grained tokens send no scope header: no scopes known, no warning", async () => {
    const client = createGitHubClient({ token: "github_pat_TESTE", fetch: userFetch(200).fetch });
    expect(await inspectCredential(client)).toEqual({ login: "octo", scopes: null, writeScopes: [] });
  });

  it("a rejected credential is a typed auth_failed error that does not contain the token", async () => {
    const client = createGitHubClient({ token: "gho_TESTE", fetch: userFetch(401).fetch });
    const error = await inspectCredential(client).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe("auth_failed");
    expect(JSON.stringify(error)).not.toContain("gho_TESTE");
    expect((error as OmtError).message).not.toContain("gho_TESTE");
  });
});

describe("writeScopes", () => {
  it("treats read:* and user:email as read-only and everything else as write-capable", () => {
    expect(writeScopes(["read:org", "read:user", "user:email", "repo", "public_repo", "gist", "admin:org", "write:packages"])).toEqual([
      "repo",
      "public_repo",
      "gist",
      "admin:org",
      "write:packages",
    ]);
  });
});
