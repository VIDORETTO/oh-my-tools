import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, type Catalog, type SyncBudget } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource, RECONCILE_PAGE_SIZE, RECONCILE_SMALL_PAGE_SIZE, rateLimitWaitMs } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";

// Each GitHub request costs ~120 ms of timers on Windows even against the in-memory fake: the Bottleneck limiters inside
// the Octokit plugins yield with setTimeout(0), which is ~15.6 ms there (1 ms on Linux). Tests that sync a few hundred
// repositories therefore use the smallest account that shows the behaviour, and this timeout is only a safety margin.
vi.setConfig({ testTimeout: 30_000 });

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-rate-"));
});

afterEach(() => {
  // Windows keeps index.db locked for a moment after the last statement; retry instead of failing the test (EPERM).
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** Fake clock for rate-limit waits: records each wait and returns at once. */
function fakeSleep(): { sleep: (ms: number) => Promise<void>; waits: number[] } {
  const waits: number[] = [];
  return { waits, sleep: async (ms) => void waits.push(ms) };
}

/** GraphQL operations the fake answered, with the variables each was sent. */
interface SentQuery {
  name: string;
  first?: number | undefined;
  after?: string | null | undefined;
}

function catalogFor(fake: FakeGitHub, sleep: (ms: number) => Promise<void>, sent: SentQuery[] = []): Catalog {
  const fetch: typeof globalThis.fetch = async (input, init) => {
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { query: string; variables?: { first?: number; after?: string | null } };
      sent.push({ name: /^\s*query\s+(\w+)/.exec(body.query)?.[1] ?? "?", first: body.variables?.first, after: body.variables?.after ?? null });
    }
    return fake.fetch(input, init);
  };
  const source = createGitHubSource(createGitHubClient({ token: "test-token", fetch }));
  return createCatalog({ dataDir, sources: [source], sleep });
}

function count(sql: string): number {
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    return (db.prepare(sql).get() as { n: number }).n;
  } finally {
    db.close();
  }
}

/**
 * The smallest account that pages: 51 own repositories (pages of 50 and 1) and 101 stars (50, 50 and 1).
 * Every own repository costs a T2 tree call, so more repositories only make the test slower on Windows.
 */
function bigAccount(owned = 51, starred = 101): FakeGitHub {
  const fake = new FakeGitHub("ana");
  for (let i = 0; i < owned; i++) fake.addRepo(`ana/tool-${String(i).padStart(3, "0")}`, { description: `Own tool number ${i}.` });
  for (let i = 0; i < starred; i++) fake.star(`dev${i}/lib-${String(i).padStart(3, "0")}`, { description: `Starred library number ${i}.` });
  return fake;
}

describe("sync under rate limits and budget (AC-028)", () => {
  it("AC-028: a 403 with retry-after on the 3rd call is waited out, the same call is made again and the report records the wait", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/cli-a", { description: "A CLI to convert files." });
    fake.star("bob/lib-x", { description: "A parsing library." });
    fake.failAt(3, 403, { "retry-after": "2" });
    const clock = fakeSleep();

    const report = await catalogFor(fake, clock.sleep).sync();

    expect(fake.calls[2]).toMatchObject({ name: "ReconcileStarred", status: 403 });
    expect(fake.calls[3]).toMatchObject({ name: "ReconcileStarred", status: 200 });
    expect(clock.waits).toEqual([2000]);
    expect(report.rateWaits).toEqual([{ operation: "reconcile starred", waitedMs: 2000 }]);
    expect(report.complete).toBe(true);
    expect(report.pending).toEqual([]);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE status = 'active'")).toBe(2);
  });

  it("AC-028: a rate limit asking for a wait longer than the limit stops the run with pending work instead of waiting", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/cli-a");
    fake.star("bob/lib-x");
    fake.failAt(3, 429, { "retry-after": "3600" });
    const clock = fakeSleep();
    const catalog = catalogFor(fake, clock.sleep);

    const report = await catalog.sync();

    expect(clock.waits).toEqual([]);
    expect(report.complete).toBe(false);
    expect(report.stopped).toMatchObject({ sourceId: "github", reason: "rate_limit" });
    expect(Date.parse(report.stopped!.resumeAfter!)).toBeGreaterThan(Date.now() + 3000 * 1000);
    expect(report.pending).toContain("resume full reconciliation of starred repositories");
    expect((await catalog.status()).pending).toContain("resume full reconciliation of starred repositories");
  });

  it("AC-028: with a budget of 5 calls the run stops, lists what is left, find works, and the next run resumes from the saved cursor", async () => {
    const fake = bigAccount();
    const sent: SentQuery[] = [];
    const clock = fakeSleep();
    const catalog = catalogFor(fake, clock.sleep, sent);
    const budget: SyncBudget = { apiCalls: 5 };

    const first = await catalog.sync({ budget });

    // detect, 2 owned pages (50 + 1), 2 starred pages (50 + 50); the 3rd starred page would be the 6th call.
    expect(fake.apiCalls).toBe(5);
    expect(first.apiCalls).toBe(5);
    expect(first.complete).toBe(false);
    expect(first.stopped).toMatchObject({ reason: "budget" });
    expect(first.stopped!.message).toContain("5 API calls");
    expect(first.pending).toEqual(["resume full reconciliation of starred repositories", "initial sync", "T2 extraction of 51 repositories"]);
    expect(first.repositories).toBe(151);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE status = 'active'")).toBe(151);
    // Every stored repository has its T1 card: no repository half-written.
    expect(count("SELECT COUNT(*) AS n FROM repositories r WHERE NOT EXISTS (SELECT 1 FROM capabilities c WHERE c.repo_node_id = r.node_id AND c.path = '')")).toBe(0);

    const found = await catalog.find({ goal: "own tool number 42" });
    expect(found.items.map((item) => item.id)).toContain("gh:ana/tool-042#");

    sent.length = 0;
    const second = await catalog.sync();

    const starredPages = sent.filter((q) => q.name === "ReconcileStarred");
    // Resumes at the 3rd starred page (offset 100), then pages the top once to catch what moved meanwhile.
    expect(starredPages[0]).toMatchObject({ after: Buffer.from("cursor:100").toString("base64") });
    expect(sent.filter((q) => q.name === "ReconcileOwned").every((q) => q.after === null)).toBe(true);
    expect(second.complete).toBe(true);
    expect(second.mode).toBe("full");
    expect(second.pending).toEqual([]);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE status = 'active'")).toBe(152);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE status = 'gone'")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE is_starred = 1")).toBe(101);
    expect((await catalog.status()).pending).toEqual([]);
  });

  it("AC-028: a run stopped by the budget in T2 keeps L1 done; the next run only finishes T2", async () => {
    const fake = new FakeGitHub("ana");
    for (let i = 0; i < 4; i++) fake.addRepo(`ana/kit-${i}`, { files: { [`skills/s${i}/SKILL.md`]: `---\nname: s${i}\ndescription: Skill ${i}.\n---\n` } });
    const clock = fakeSleep();
    const catalog = catalogFor(fake, clock.sleep);

    const first = await catalog.sync({ budget: { restCalls: 2 } });

    expect(first.complete).toBe(false);
    expect(first.stopped).toMatchObject({ reason: "budget" });
    expect(first.stopped!.message).toContain("2 REST calls");
    expect(first.pending).toEqual(["T2 extraction of 2 repositories"]);

    fake.calls.length = 0;
    const second = await catalog.sync();

    expect(second.complete).toBe(true);
    expect(second.mode).toBe("none");
    expect(fake.calls.filter((c) => c.name === "GET /repos/{owner}/{repo}/git/trees/{tree_sha}")).toHaveLength(2);
    expect(second.pending).toEqual([]);
  });
});

describe("rate-limit headers", () => {
  it("the wait comes from retry-after, or from x-ratelimit-reset when the quota is spent or GraphQL says RATE_LIMITED", () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0);
    const reset = String(now / 1000 + 120);
    expect(rateLimitWaitMs({ status: 403, response: { headers: { "retry-after": "2" } } }, now)).toBe(2000);
    expect(rateLimitWaitMs({ status: 403, response: { headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset } } }, now)).toBe(121_000);
    expect(rateLimitWaitMs({ errors: [{ type: "RATE_LIMITED" }], headers: { "x-ratelimit-reset": reset } }, now)).toBe(121_000);
    expect(rateLimitWaitMs({ status: 403, response: { headers: { "x-ratelimit-remaining": "4999" } } }, now)).toBeNull();
    expect(rateLimitWaitMs({ status: 502, response: { headers: { "retry-after": "2" } } }, now)).toBeNull();
  });
});

describe("adaptive L1 page (ADR-004 decision 4, FD-002)", () => {
  it("a 502 with an HTML body is not retried at the same size: the same cursor is asked again at 25, and later pages stay at 25", async () => {
    const fake = bigAccount();
    const sent: SentQuery[] = [];
    const clock = fakeSleep();
    // Call 2 is the first owned page.
    fake.failAt(2, 502, {}, "<html><body>Bad gateway</body></html>");

    const report = await catalogFor(fake, clock.sleep, sent).sync();

    const owned = sent.filter((q) => q.name === "ReconcileOwned");
    expect(owned[0]).toMatchObject({ first: RECONCILE_PAGE_SIZE, after: null });
    expect(owned[1]).toMatchObject({ first: RECONCILE_SMALL_PAGE_SIZE, after: null });
    expect(owned.slice(1).every((q) => q.first === RECONCILE_SMALL_PAGE_SIZE)).toBe(true);
    expect(owned).toHaveLength(1 + 3);
    expect(fake.calls.filter((c) => c.status === 502)).toHaveLength(1);
    expect(report.complete).toBe(true);
    expect(count("SELECT COUNT(*) AS n FROM repositories WHERE status = 'active'")).toBe(152);
  });

  it("a page that fails again at 25 fails the run with source_failed and keeps the progress for the next run", async () => {
    const fake = bigAccount();
    const clock = fakeSleep();
    fake.failAt(2, 502);
    fake.failAt(3, 504);
    const catalog = catalogFor(fake, clock.sleep);

    await expect(catalog.sync()).rejects.toMatchObject({ code: "source_failed" });

    const status = await catalog.status();
    expect(status.errors[0]).toMatchObject({ code: "source_failed" });
    expect(status.pending).toContain("resume full reconciliation of owned repositories");
  });
});
