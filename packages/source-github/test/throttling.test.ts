import { afterEach, describe, expect, it, vi } from "vitest";
import { OmtError } from "@oh-my-tools/core";
import { createGitHubClient, MAX_THROTTLE_RETRY_S } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";

afterEach(() => {
  vi.useRealTimers();
});

const ok = () => new Response(JSON.stringify({ data: { viewer: { login: "octo" } } }), { status: 200, headers: { "content-type": "application/json" } });

function limited(headers: Record<string, string>, message: string, status = 403): Response {
  return new Response(JSON.stringify({ message }), { status, headers: { "content-type": "application/json", ...headers } });
}

/** A fetch that answers from `answers` in order (the last one repeats) and counts calls and concurrency. */
function scriptedFetch(answers: (() => Response)[], delayMs = 0) {
  const state = { calls: 0, inFlight: 0, maxInFlight: 0 };
  const fetch: typeof globalThis.fetch = async () => {
    const answer = answers[Math.min(state.calls, answers.length - 1)]!;
    state.calls++;
    state.inFlight++;
    state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    state.inFlight--;
    return answer();
  };
  return { state, fetch };
}

const query = (client: ReturnType<typeof createGitHubClient>) => client.graphql<{ viewer: { login: string } }>("query { viewer { login } }");

describe("throttling of the read-only client (FD-003, FD-013, FD-020)", () => {
  it("does not space consecutive GraphQL queries by ~1 s", async () => {
    const { fetch, state } = scriptedFetch([ok]);
    const client = createGitHubClient({ token: "t", fetch });

    const start = performance.now();
    for (let i = 0; i < 6; i++) await query(client);
    const elapsed = performance.now() - start;

    expect(state.calls).toBe(6);
    // With the plugin's default write group this took at least 5 s.
    expect(elapsed).toBeLessThan(1000);
  });

  it("never runs two requests at once, GraphQL and REST together", async () => {
    const { fetch, state } = scriptedFetch([ok], 10);
    const client = createGitHubClient({ token: "t", fetch });

    await Promise.all([query(client), query(client), client.request("GET /user"), query(client), client.request("GET /user"), query(client)]);

    expect(state.calls).toBe(6);
    expect(state.maxInFlight).toBe(1);
  });

  it("does not wait on a limit that asks for more than 60 s: the error surfaces after one request", async () => {
    const { fetch, state } = scriptedFetch([() => limited({ "retry-after": "120" }, "You have exceeded a secondary rate limit.")]);
    const client = createGitHubClient({ token: "t", fetch });

    const start = performance.now();
    const error = await query(client).then(() => undefined, (caught: unknown) => caught);

    expect(error).toMatchObject({ status: 403 });
    expect(state.calls).toBe(1);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("does not sleep until the reset of an exhausted primary quota (~1 h)", async () => {
    const reset = String(Math.floor(Date.now() / 1000) + 3600);
    const { fetch, state } = scriptedFetch([() => limited({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset }, "API rate limit exceeded")]);
    const client = createGitHubClient({ token: "t", fetch });

    const error = await query(client).then(() => undefined, (caught: unknown) => caught);

    expect(error).toMatchObject({ status: 403 });
    expect(state.calls).toBe(1);
  });

  it("reaches the sync as `rate_limited` with the wait the source asked for (secondary, primary and GraphQL RATE_LIMITED)", async () => {
    const reset = String(Math.floor(Date.now() / 1000) + 3600);
    const cases: { name: string; answer: () => Response; minMs: number }[] = [
      { name: "secondary", answer: () => limited({ "retry-after": "120" }, "You have exceeded a secondary rate limit."), minMs: 120_000 },
      { name: "primary", answer: () => limited({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset }, "API rate limit exceeded"), minMs: 3_000_000 },
      {
        name: "graphql",
        answer: () => new Response(JSON.stringify({ errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }], data: null }), { status: 200, headers: { "content-type": "application/json", "x-ratelimit-reset": reset } }),
        minMs: 3_000_000,
      },
    ];
    for (const { name, answer, minMs } of cases) {
      const { fetch, state } = scriptedFetch([answer]);
      const source = createGitHubSource(createGitHubClient({ token: "t", fetch }));
      const error = await source.detect().then(() => undefined, (caught: unknown) => caught);
      expect(error, name).toBeInstanceOf(OmtError);
      expect((error as OmtError).code, name).toBe("rate_limited");
      expect((error as OmtError).retryAfterMs, name).toBeGreaterThanOrEqual(minMs);
      expect(state.calls, name).toBe(1);
    }
  });

  it(`retries once when the wait is ${MAX_THROTTLE_RETRY_S} s or less, and the second occurrence surfaces`, async () => {
    vi.useFakeTimers();
    const { fetch, state } = scriptedFetch([() => limited({ "retry-after": "2" }, "You have exceeded a secondary rate limit."), ok]);
    const client = createGitHubClient({ token: "t", fetch });

    const pending = query(client);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(pending).resolves.toEqual({ viewer: { login: "octo" } });
    expect(state.calls).toBe(2);

    const again = scriptedFetch([() => limited({ "retry-after": "2" }, "You have exceeded a secondary rate limit.")]);
    const stubborn = createGitHubClient({ token: "t", fetch: again.fetch });
    const outcome = stubborn.graphql("query { viewer { login } }").then(() => undefined, (caught: unknown) => caught);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await outcome).toMatchObject({ status: 403 });
    expect(again.state.calls).toBe(2);
  });
});
