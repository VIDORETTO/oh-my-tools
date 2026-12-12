import { Octokit } from "@octokit/rest";
import { retry } from "@octokit/plugin-retry";
import { throttling } from "@octokit/plugin-throttling";
import { OmtError } from "@oh-my-tools/core";
import { writeScopes } from "./credentials/index.ts";
import { installReadOnlyGuard } from "./read-only.ts";

const ReadOnlyOctokit = Octokit.plugin(throttling, retry);

export type GitHubClient = Octokit & ReturnType<typeof throttling> & ReturnType<typeof retry>;

export interface GitHubClientOptions {
  token: string;
  /** Injected in tests (fake GitHub); defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch;
  baseUrl?: string;
}

/** Longest wait, in seconds, the client sleeps through by itself; beyond it the rate-limit error goes up to the sync (FD-013). */
export const MAX_THROTTLE_RETRY_S = 60;

/** What the throttling plugin needs of a Bottleneck group: `key(id).schedule(options, fn, ...args)`. */
interface LimiterGroup {
  key(id: string): { schedule<T>(options: object, fn: (...args: never[]) => Promise<T> | T, ...args: never[]): Promise<T> };
}

/**
 * A group that runs one job at a time, in order, without spacing (a Bottleneck group with `maxConcurrent: 1`
 * and `minTime: 0`, in a few lines so the client needs no direct dependency on Bottleneck).
 */
export function serialLimiter(): LimiterGroup {
  let tail: Promise<unknown> = Promise.resolve();
  const limiter = {
    schedule<T>(_options: object, fn: (...args: never[]) => Promise<T> | T, ...args: never[]): Promise<T> {
      const run = tail.then(() => fn(...args));
      tail = run.catch(() => undefined);
      return run;
    },
  };
  return { key: () => limiter };
}

/** The plugin's `global` and `write` groups, which its types leave out (the code reads them from the same options). */
function serialGroups(): { global: LimiterGroup; write: LimiterGroup } {
  return { global: serialLimiter(), write: serialLimiter() };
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
      // The plugin puts every POST, read-only GraphQL queries included, in a `write` group spaced 1 s apart (meant for
      // mutations). This client refuses anything that is not a read, so the spacing only slowed the sync (FD-003, FD-020).
      // GitHub asks for serial requests; both groups below run one request at a time, with no spacing.
      ...(serialGroups() as object),
      // A limit that asks for a short wait is waited out once; a longer one reaches the core, which stops the run
      // with pending work and a message instead of sleeping up to an hour (FD-013, AC-028).
      onRateLimit: (retryAfter: number, _options: object, _octokit: unknown, retryCount: number) => retryCount < 1 && retryAfter <= MAX_THROTTLE_RETRY_S,
      onSecondaryRateLimit: (retryAfter: number, _options: object, _octokit: unknown, retryCount: number) => retryCount < 1 && retryAfter <= MAX_THROTTLE_RETRY_S,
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
