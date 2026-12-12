import { Octokit } from "@octokit/rest";
import { OmtError } from "@oh-my-tools/core";
import { writeScopes } from "./credentials/index.ts";
import { installReadOnlyGuard } from "./read-only.ts";

export type GitHubClient = Octokit;

export interface GitHubClientOptions {
  token: string;
  /** Injected in tests (fake GitHub); defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch;
  baseUrl?: string;
}

/** Longest wait, in seconds, the client sleeps through by itself; beyond it the rate-limit error goes up to the sync (FD-013). */
export const MAX_THROTTLE_RETRY_S = 60;

/** Statuses that are never retried: the request itself is wrong, asking again returns the same answer. */
const DO_NOT_RETRY = new Set([400, 401, 403, 404, 410, 422, 451]);
/** Retries of a transient failure (5xx, network error), unless the request sets `request: { retries }`. */
const DEFAULT_RETRIES = 3;

interface FailedRequest {
  status?: unknown;
  message?: unknown;
  response?: { headers?: Record<string, unknown>; data?: { errors?: { type?: string }[] } };
}

function headerText(headers: Record<string, unknown> | undefined, name: string): string | undefined {
  const value = headers?.[name];
  return value === undefined || value === null ? undefined : String(value);
}

/**
 * Seconds GitHub asks to wait when `error` is a rate limit the client could sleep through: a secondary limit
 * (`retry-after`, 60 s when absent) or a spent primary quota (until `x-ratelimit-reset`, plus 1 s). `null` otherwise.
 */
function rateLimitWaitSeconds(error: FailedRequest, now: number): number | null {
  if (error.status !== 403 && error.status !== 429) return null;
  const headers = error.response?.headers;
  if (/\bsecondary rate\b/i.test(String(error.message ?? ""))) return Number(headerText(headers, "retry-after")) || 60;
  const limited = headerText(headers, "x-ratelimit-remaining") === "0" || (error.response?.data?.errors ?? []).some((item) => item.type === "RATE_LIMITED");
  if (!limited) return null;
  return Math.max(Math.ceil(~~Number(headerText(headers, "x-ratelimit-reset")) - now / 1000) + 1, 0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Serial requests plus rate-limit waits and transient-failure retries, in one hook (FD-025). It replaces
 * `@octokit/plugin-throttling` and `@octokit/plugin-retry`, whose Bottleneck limiters yield with `setTimeout(0)`
 * several times per request: ~120 ms per request on Windows (timer resolution ~15.6 ms), even against an in-memory fake.
 * Here a request that does not fail waits on no timer at all.
 *
 * - One request at a time, GraphQL and REST together, in order (GitHub asks for serial requests; FD-020), with no spacing:
 *   this client refuses anything that is not a read, so the plugin's 1 s spacing of writes does not apply.
 * - A rate limit that asks for a short wait (`MAX_THROTTLE_RETRY_S` or less) is waited out once, holding the queue; a
 *   longer one reaches the core, which stops the run with pending work instead of sleeping up to an hour (FD-013, AC-028).
 * - A 5xx or network error (Octokit reports it as status 500) is retried up to 3 times after 1, 4 and 9 s,
 *   unless the request sets `request: { retries }` (the reconcile pages use 0 and shrink the page instead, ADR-004).
 */
function installRequestPolicy(octokit: Octokit): void {
  let tail: Promise<unknown> = Promise.resolve();
  octokit.hook.wrap("request", (request, options) => {
    const run = tail.then(() => attempt(request, options as RequestOptions) as Promise<never>);
    tail = run.catch(() => undefined);
    return run;
  });
}

type Send = (options: never) => unknown;
interface RequestOptions {
  request?: { retries?: number };
}

async function attempt(request: Send, options: RequestOptions): Promise<unknown> {
  const maxRetries = options.request?.retries ?? DEFAULT_RETRIES;
  let limitRetries = 0;
  let failures = 0;
  for (;;) {
    try {
      const response = (await request(options as never)) as { data?: { errors?: { message?: string }[] } };
      // GraphQL answers some server faults with 200 and an error body; they are 5xx in everything but the status.
      if (/Something went wrong while executing your query/.test(response.data?.errors?.[0]?.message ?? "")) {
        throw Object.assign(new Error(response.data!.errors![0]!.message), { status: 500, response });
      }
      return response;
    } catch (error) {
      const failed = error as FailedRequest;
      const limitWait = rateLimitWaitSeconds(failed, Date.now());
      if (limitWait !== null) {
        if (limitRetries >= 1 || limitWait > MAX_THROTTLE_RETRY_S) throw error;
        limitRetries++;
        await sleep(limitWait * 1000);
        continue;
      }
      const status = failed.status;
      if (typeof status !== "number" || status < 400 || DO_NOT_RETRY.has(status) || failures >= maxRetries) throw error;
      failures++;
      await sleep(failures * failures * 1000);
    }
  }
}

const silentLog = { debug() {}, info() {}, warn() {}, error() {} };

/**
 * Octokit with serial requests, rate-limit waits and retry (see `installRequestPolicy`), plus a guard that refuses
 * any write before the request leaves the machine (AC-046). The library never logs.
 */
export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const client = new Octokit({
    auth: options.token,
    userAgent: "oh-my-tools",
    log: silentLog,
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
    ...(options.fetch === undefined ? {} : { request: { fetch: options.fetch } }),
  });
  installRequestPolicy(client);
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
