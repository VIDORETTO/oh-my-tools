import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../src/client.ts";
import { DETECT_CHANGES_QUERY, RECONCILE_OWNED_QUERY, RECONCILE_STARRED_QUERY, TREE_PARAMS, TREE_ROUTE, buildReadFilesQuery, COMPARE_ROUTE } from "../src/queries/index.ts";
import { FakeGitHub } from "./fake-github.ts";

// The throttling plugin spaces GraphQL calls at least 1 s apart, the fake included.
vi.setConfig({ testTimeout: 30_000 });

/**
 * Oracle: real GitHub answers recorded in spike S1 (public repositories only).
 * The fake must return the same field structure for the same operation.
 */
const recorded = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../fixtures/recorded/public/${file}`, import.meta.url), "utf8"));

/** Lists structural differences: same keys on objects, same kind on scalars; `null` matches anything; arrays compare their first items. */
function shapeDiff(expected: unknown, actual: unknown, path = "$"): string[] {
  if (expected === null || actual === null || expected === undefined || actual === undefined) return [];
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) return [`${path}: array vs ${typeof actual}`];
    return expected.length && actual.length ? shapeDiff(expected[0], actual[0], `${path}[0]`) : [];
  }
  if (typeof expected === "object" || typeof actual === "object") {
    if (typeof expected !== "object" || typeof actual !== "object") return [`${path}: ${typeof expected} vs ${typeof actual}`];
    const e = Object.keys(expected as object).sort();
    const a = Object.keys(actual as object).sort();
    const missing = e.filter((k) => !a.includes(k)).map((k) => `${path}.${k}: missing in fake`);
    const extra = a.filter((k) => !e.includes(k)).map((k) => `${path}.${k}: not in GitHub's answer`);
    const nested = e.filter((k) => a.includes(k)).flatMap((k) => shapeDiff((expected as Record<string, unknown>)[k], (actual as Record<string, unknown>)[k], `${path}.${k}`));
    return [...missing, ...extra, ...nested];
  }
  return typeof expected === typeof actual ? [] : [`${path}: ${typeof expected} vs ${typeof actual}`];
}

/** A scenario where every optional field is filled, so nothing hides behind `null`. */
function richFake(): FakeGitHub {
  const fake = new FakeGitHub("fixture-user");
  fake.addRepo("upstream/base", { topics: ["cli"], latestRelease: { tagName: "v1.0.0", publishedAt: "2026-01-01T00:00:00Z" } });
  fake.addRepo("fixture-user/fork-of-base", {
    fork: { parent: "upstream/base", aheadBy: 0, behindBy: 4 },
    topics: ["tools", "agents"],
    languages: { TypeScript: 9000, Shell: 100 },
    latestRelease: { tagName: "v0.1.0", publishedAt: "2026-02-01T00:00:00Z" },
    homepage: "https://example.org",
    files: { "readme.md": "# lower\n", "package.json": "{}" },
  });
  fake.addRepo("fixture-user/fixture-user", { files: { "package.json": "{}" } });
  fake.star("other/lib", { topics: ["ai-agents"], latestRelease: { tagName: "v2.0.0", publishedAt: "2026-03-01T00:00:00Z" }, homepage: "https://lib.example" });
  return fake;
}

describe("shapeDiff (the oracle itself)", () => {
  it("reports missing, extra and mistyped fields", () => {
    expect(shapeDiff({ a: 1, b: { c: 2 }, d: [{ e: "x" }] }, { a: "1", b: {}, d: [{ e: "y", f: 1 }] })).toEqual([
      "$.a: number vs string",
      "$.b.c: missing in fake",
      "$.d[0].f: not in GitHub's answer",
    ]);
  });
});

describe("FakeGitHub matches the answers recorded from GitHub (TK-002 fixtures)", () => {
  it("DetectChanges", async () => {
    const fake = richFake();
    const data = await createGitHubClient({ token: "t", fetch: fake.fetch }).graphql(DETECT_CHANGES_QUERY, { first: 1 });
    expect(shapeDiff(recorded("detect.json"), data)).toEqual([]);
  });

  it("ReconcileOwned and ReconcileStarred (with README text)", async () => {
    const fake = richFake();
    const client = createGitHubClient({ token: "t", fetch: fake.fetch });
    const owned = await client.graphql(RECONCILE_OWNED_QUERY, { first: 50, after: null, withReadme: true });
    const starred = await client.graphql(RECONCILE_STARRED_QUERY, { first: 50, after: null, withReadme: true });
    expect(shapeDiff(recorded("reconcile-owned.json"), owned)).toEqual([]);
    expect(shapeDiff(recorded("reconcile-starred.json"), starred)).toEqual([]);
  });

  it("ReadFiles: existing file has a blob, missing file is null", async () => {
    const fake = richFake();
    const built = buildReadFilesQuery([{ owner: "fixture-user", name: "fixture-user", rev: "HEAD", paths: ["README.md", "package.json"] }]);
    const data = await createGitHubClient({ token: "t", fetch: fake.fetch }).graphql<Record<string, unknown>>(built.query, built.variables);
    const sample = recorded("read-files.json") as { data: Record<string, unknown> };
    expect(shapeDiff(sample.data, data)).toEqual([]);
    const missing = buildReadFilesQuery([{ owner: "fixture-user", name: "fixture-user", rev: "HEAD", paths: ["nope.txt"] }]);
    const none = await createGitHubClient({ token: "t", fetch: fake.fetch }).graphql<{ r0: { f0: unknown } }>(missing.query, missing.variables);
    expect(none.r0.f0).toBeNull();
  });

  it("tree: 200 with ETag, then 304 with If-None-Match, as GitHub answered", async () => {
    const fake = richFake();
    const client = createGitHubClient({ token: "t", fetch: fake.fetch });
    const tree = recorded("tree.json") as { status: number; headers: { etag: string }; data: unknown };
    const first = await client.request(TREE_ROUTE, { owner: "fixture-user", repo: "fixture-user", tree_sha: "HEAD", ...TREE_PARAMS });
    expect(first.status).toBe(tree.status);
    expect(first.headers.etag).toMatch(/^W\/".+"$/);
    expect(shapeDiff(tree.data, first.data)).toEqual([]);

    const notModified = recorded("tree-not-modified.json") as { status: number };
    const again = await client
      .request(TREE_ROUTE, { owner: "fixture-user", repo: "fixture-user", tree_sha: "HEAD", ...TREE_PARAMS, headers: { "if-none-match": first.headers.etag! } })
      .then(() => 200, (error: { status: number }) => error.status);
    expect(again).toBe(notModified.status);
  });

  it("compare: ahead_by and behind_by of a fork", async () => {
    const fake = richFake();
    const response = await createGitHubClient({ token: "t", fetch: fake.fetch }).request(COMPARE_ROUTE, { owner: "fixture-user", repo: "fork-of-base", basehead: "upstream:main...main", per_page: 1 });
    const sample = recorded("compare.json") as { data: Record<string, unknown> };
    const picked = Object.fromEntries(Object.keys(sample.data).map((k) => [k, (response.data as unknown as Record<string, unknown>)[k]]));
    expect(shapeDiff(sample.data, picked)).toEqual([]);
    expect(picked).toEqual({ status: "behind", ahead_by: 0, behind_by: 4, total_commits: 0 });
  });

  it("counts every call and the GraphQL cost", async () => {
    const fake = richFake();
    const client = createGitHubClient({ token: "t", fetch: fake.fetch });
    await client.graphql(DETECT_CHANGES_QUERY, { first: 1 });
    await client.request("GET /user");
    expect(fake.apiCalls).toBe(2);
    expect(fake.cost).toBe(1);
    expect(fake.calls.map((c) => c.name)).toEqual(["DetectChanges", "GET /user"]);
  });

  it("failNext answers the next request with the injected status", async () => {
    const fake = richFake();
    fake.failNext(401);
    const status = await createGitHubClient({ token: "t", fetch: fake.fetch })
      .request("GET /user")
      .then(() => 200, (error: { status: number }) => error.status);
    expect(status).toBe(401);
  });
});
