import { Octokit } from "@octokit/rest";
import { retry } from "@octokit/plugin-retry";
import { throttling } from "@octokit/plugin-throttling";
import { OmtError } from "@oh-my-tools/core";
import { writeScopes } from "./credentials/index.ts";
import { installReadOnlyGuard } from "./read-only.ts";

const ReadOnlyOctokit = Octokit.plugin(throttling, retry);

export type GitHubClient = InstanceType<typeof ReadOnlyOctokit>;

export interface GitHubClientOptions {
  token: string;
  /** Injected in tests (fake GitHub); defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch;
  baseUrl?: string;
}

const silentLog = { debug() {}, info() {}, warn() {}, error() {} };

/**
 * Octokit with throttling and retry, plus a guard that refuses any write
 * before the request leaves the machine (AC-046). The library never logs.
 */
export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const client = new ReadOnlyOctokit({
    auth: options.token,
    userAgent: "oh-my-tools",
    log: silentLog,
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
    ...(options.fetch === undefined ? {} : { request: { fetch: options.fetch } }),
    throttle: {
      onRateLimit: (_retryAfter: number, _options: object, _octokit: unknown, retryCount: number) => retryCount < 1,
      onSecondaryRateLimit: (_retryAfter: number, _options: object, _octokit: unknown, retryCount: number) => retryCount < 1,
    },
  });
  installReadOnlyGuard(client);
  return client;
}

export interface CredentialInfo {
  login: string;
  /** Classic OAuth scopes from `x-oauth-scopes`; `null` when GitHub does not report them (fine-grained tokens). */
  scopes: string[] | null;
  writeScopes: string[];
}

/** Reads the account and scopes behind the client's credential with one `GET /user`. */
export async function inspectCredential(client: GitHubClient): Promise<CredentialInfo> {
  try {
    const response = await client.request("GET /user");
    const header = response.headers["x-oauth-scopes"];
    const scopes =
      typeof header === "string"
        ? header
            .split(",")
            .map((scope) => scope.trim())
            .filter((scope) => scope !== "")
        : null;
    return { login: response.data.login, scopes, writeScopes: scopes === null ? [] : writeScopes(scopes) };
  } catch (error) {
    if (error instanceof OmtError) throw error;
    const status = (error as { status?: unknown }).status;
    if (status === 401 || status === 403) {
      throw new OmtError(
        "auth_failed",
        "GitHub rejected the credential (expired, revoked or without access). Run `gh auth login` again, or create a new read-only token and run `omt auth login --with-token`.",
        { hint: "omt auth login --with-token" },
      );
    }
    throw new OmtError("auth_failed", `Could not reach GitHub to check the credential (${status === undefined ? "network error" : `HTTP ${String(status)}`}).`);
  }
}
