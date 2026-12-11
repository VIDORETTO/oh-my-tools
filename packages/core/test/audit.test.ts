import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendAudit, createCatalog } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";

let dataDir: string;
const TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/;
const SECRET = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8";

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-audit-"));
});
afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function lines(): Record<string, unknown>[] {
  return readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe("appendAudit", () => {
  it("creates logs/audit.jsonl and appends one JSON line per call with ts, action and summary", () => {
    const now = new Date("2026-01-02T03:04:05.000Z");
    appendAudit(dataDir, { action: "install", summary: "installed claude-code" }, { clock: () => now });
    appendAudit(dataDir, { action: "prefs", summary: "added", details: { id: "x" } });
    const [first, second] = lines();
    expect(first).toEqual({ ts: "2026-01-02T03:04:05.000Z", action: "install", summary: "installed claude-code" });
    expect(second?.details).toEqual({ id: "x" });
    expect(typeof second?.ts).toBe("string");
  });

  it("redacts tokens in summary and nested details, leaving no token on disk", () => {
    appendAudit(dataDir, { action: "sync", summary: `used ${SECRET}`, details: { header: `Bearer ${SECRET}`, list: [SECRET], n: 3, nested: { pat: "github_pat_" + "B".repeat(30) } } });
    const raw = readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8");
    expect(raw).not.toMatch(TOKEN);
    expect(raw).not.toContain(SECRET);
    expect(raw).toContain("[redacted]");
    expect((lines()[0]?.details as { n: number }).n).toBe(3);
  });

  it("redacts values under secret-looking keys", () => {
    appendAudit(dataDir, { action: "auth", summary: "s", details: { token: "opaque-value", password: "p" } });
    expect(lines()[0]?.details).toEqual({ token: "[redacted]", password: "[redacted]" });
  });
});

describe("sync writes an audit line (AC-018)", () => {
  it("one { ts, action: sync, summary } line after a sync, with no token", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/cli-a", { description: "A CLI.", topics: ["cli"] });
    const source = createGitHubSource(createGitHubClient({ token: SECRET, fetch: fake.fetch }));
    const catalog = createCatalog({ dataDir, sources: [source] });
    await catalog.sync();
    const all = lines();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ action: "sync" });
    expect(typeof all[0]?.ts).toBe("string");
    expect(typeof all[0]?.summary).toBe("string");
    expect(readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8")).not.toMatch(TOKEN);
  });
});
