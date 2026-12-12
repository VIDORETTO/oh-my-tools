import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, type Catalog } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";

vi.setConfig({ testTimeout: 15_000 });

const DAY_MS = 24 * 60 * 60 * 1000;
let dataDir: string;
let clockMs: number;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-incr-"));
  clockMs = Date.UTC(2026, 5, 1, 12, 0, 0);
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function catalogFor(fake: FakeGitHub): Catalog {
  const source = createGitHubSource(createGitHubClient({ token: "test-token", fetch: fake.fetch }));
  return createCatalog({ dataDir, sources: [source], clock: () => new Date(clockMs) });
}

/** Moves the clock past the daily full reconciliation (MASTER, cost table: "Diária, ou quando totalCount diverge"). */
function nextDay(): void {
  clockMs += DAY_MS + 60_000;
}

function rows<T>(sql: string, ...params: string[]): T[] {
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    return db.prepare(sql).all(...params) as unknown as T[];
  } finally {
    db.close();
  }
}

function cardShas(): Map<string, string> {
  return new Map(rows<{ id: string; card_sha: string }>("SELECT id, card_sha FROM capabilities").map((r) => [r.id, r.card_sha]));
}

function anaAccount(): FakeGitHub {
  const fake = new FakeGitHub("ana");
  // No description: the summary comes from the README's first paragraph, so a README change
  // shows in search. A word only deeper in the README stays under the relevance floor (TK-006).
  fake.addRepo("ana/cli-a", { description: null, readme: "# cli-a\n\nConverts files between formats from the terminal.\n" });
  fake.addRepo("ana/notes", { description: "Personal notes app." });
  fake.star("bob/lib-x", { description: "A parsing library." });
  fake.star("eve/tool-y", { description: null, readme: "# tool-y\n\nA screen recorder that exports GIF.\n" });
  return fake;
}

async function synced(fake: FakeGitHub): Promise<Catalog> {
  const catalog = catalogFor(fake);
  await catalog.sync();
  return catalog;
}

describe("incremental sync (L0/L1)", () => {
  it("AC-020: nothing changed on the account → at most 3 API calls and the report says nothing changed", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);
    const before = fake.apiCalls;

    const report = await catalog.sync();

    expect(fake.apiCalls - before).toBeLessThanOrEqual(3);
    expect(report.apiCalls).toBe(fake.apiCalls - before);
    expect(report.changed).toBe(false);
    expect(report.mode).toBe("none");
    expect(report.repositories).toBe(0);
  });

  it("AC-032: sync({ full: true }) without any divergence still runs the full reconciliation", async () => {
    // 60 stars: two starred pages of 50, so a full pass (L0 + 1 owned + 2 starred) is > 3 calls, L0 alone is 1.
    const fake = anaAccount();
    for (let i = 0; i < 58; i++) fake.star(`pat/lib-${String(i).padStart(2, "0")}`);
    const catalog = await synced(fake);
    const before = fake.apiCalls;

    const report = await catalog.sync({ full: true });

    expect(fake.apiCalls - before).toBeGreaterThan(3);
    expect(report.mode).toBe("full");
    expect(report.repositories).toBe(62);
  });

  it("AC-021: a new star → only that repository is indexed, find returns it, every other card_sha is unchanged", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);
    const shas = cardShas();

    fake.star("zed/new-tool", { description: "A new tool for batch image resizing." });
    const report = await catalog.sync();

    expect(report.mode).toBe("incremental");
    expect(report.repositories).toBe(1);
    const after = cardShas();
    for (const [id, sha] of shas) expect(after.get(id), id).toBe(sha);
    expect(after.has("gh:zed/new-tool#")).toBe(true);
    const found = await catalog.find({ goal: "new tool" });
    expect(found.items.map((i) => i.id)).toContain("gh:zed/new-tool#");
  });

  it("a new commit to an own repository README is picked up incrementally, without a full reconciliation", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.setReadme("ana/cli-a", "# cli-a\n\nNow also renders flamegraphs from profiles.\n");
    const report = await catalog.sync();

    expect(report.mode).toBe("incremental");
    expect(report.repositories).toBe(1);
    const found = await catalog.find({ goal: "flamegraphs" });
    expect(found.items.map((i) => i.id)).toEqual(["gh:ana/cli-a#"]);
  });

  it("AC-022: a removed star → count diverges, full reconciliation, the capability is gone, out of find, and its row stays", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);
    expect((await catalog.find({ goal: "parsing library" })).items.map((i) => i.id)).toContain("gh:bob/lib-x#");

    fake.unstar("bob/lib-x");
    const report = await catalog.sync();

    expect(report.mode).toBe("full");
    expect(rows<{ status: string }>("SELECT status FROM repositories WHERE full_name = ?", "bob/lib-x")).toEqual([{ status: "gone" }]);
    expect(rows("SELECT id FROM capabilities WHERE id = ?", "gh:bob/lib-x#")).toHaveLength(1);
    expect((await catalog.find({ goal: "parsing library" })).items.map((i) => i.id)).not.toContain("gh:bob/lib-x#");
    expect(report.capabilities).toBe(3);
  });

  it("FD-008: a star removed and another added in the same interval keeps totalCount, yet the removed one goes gone in this run, not at the daily pass", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.unstar("bob/lib-x");
    fake.star("zed/new-tool", { description: "A new tool for batch image resizing." });
    const report = await catalog.sync();

    expect(report.mode).toBe("full");
    expect(rows<{ status: string }>("SELECT status FROM repositories WHERE full_name = ?", "bob/lib-x")).toEqual([{ status: "gone" }]);
    expect((await catalog.find({ goal: "parsing library" })).items.map((i) => i.id)).not.toContain("gh:bob/lib-x#");
    expect((await catalog.find({ goal: "new tool" })).items.map((i) => i.id)).toContain("gh:zed/new-tool#");
  });

  it("FD-008: a removed star plus a re-star of an already stored one (no new row) still diverges from totalCount and goes full in the same run", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.unstar("bob/lib-x");
    fake.star("eve/tool-y");
    const report = await catalog.sync();

    expect(report.mode).toBe("full");
    expect(rows<{ status: string }>("SELECT status FROM repositories WHERE full_name = ?", "bob/lib-x")).toEqual([{ status: "gone" }]);
  });

  it("FD-008: new stars matching the totalCount delta keep the sync incremental", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.star("zed/one", { description: "One." });
    fake.star("zed/two", { description: "Two." });
    expect((await catalog.sync()).mode).toBe("incremental");
  });

  it("AC-023: a renamed repository (same node_id) → one capability under the new name, no duplicate, the old id resolves to it", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.rename("bob/lib-x", "bob/lib-y");
    nextDay();
    const report = await catalog.sync();

    expect(report.mode).toBe("full");
    const ids = rows<{ id: string }>("SELECT id FROM capabilities WHERE id LIKE 'gh:bob/%'").map((r) => r.id);
    expect(ids).toEqual(["gh:bob/lib-y#"]);
    const shown = (await catalog.show("gh:bob/lib-x#")) as { id: string; requestedId: string };
    expect(shown.id).toBe("gh:bob/lib-y#");
    expect(shown.requestedId).toBe("gh:bob/lib-x#");
  });

  it("a rename alone is not seen by L0: before the daily full reconciliation the old name stays (ADR-004, consequences)", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.rename("bob/lib-x", "bob/lib-y");
    const report = await catalog.sync();

    expect(report.mode).toBe("none");
    expect(rows("SELECT id FROM capabilities WHERE id = ?", "gh:bob/lib-x#")).toHaveLength(1);
  });

  it("AC-024: a starred repository transferred to another owner → owner_changed visible in find and show", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.transfer("eve/tool-y", "mallory");
    nextDay();
    await catalog.sync();

    const item = (await catalog.find({ goal: "screen recorder" })).items.find((i) => i.id === "gh:mallory/tool-y#");
    expect(item?.flags).toContain("owner_changed");
    const shown = (await catalog.show("gh:eve/tool-y#")) as { id: string; flags: string[] };
    expect(shown.id).toBe("gh:mallory/tool-y#");
    expect(shown.flags).toContain("owner_changed");

    // The alert is sticky: a later reconciliation keeps it.
    nextDay();
    await catalog.sync();
    expect((await catalog.find({ goal: "screen recorder" })).items[0]?.flags).toContain("owner_changed");
  });

  it("AC-026: a changed README on a starred repository → the T1 card is re-extracted and search finds the new text", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);
    const before = cardShas().get("gh:eve/tool-y#");

    fake.setReadme("eve/tool-y", "# tool-y\n\nRecords the screen and uploads to a quasar bucket.\n");
    nextDay();
    await catalog.sync();

    expect(cardShas().get("gh:eve/tool-y#")).not.toBe(before);
    expect((await catalog.find({ goal: "quasar" })).items.map((i) => i.id)).toEqual(["gh:eve/tool-y#"]);
  });

  it("AC-027: an archived repository is flagged with the reason in the result; a deleted one (404) is gone", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.archive("eve/tool-y");
    fake.delete("bob/lib-x");
    nextDay();
    await catalog.sync();

    const item = (await catalog.find({ goal: "screen recorder" })).items.find((i) => i.id === "gh:eve/tool-y#");
    expect(item?.flags).toContain("archived");
    expect(rows<{ status: string }>("SELECT status FROM repositories WHERE full_name = ?", "bob/lib-x")).toEqual([{ status: "gone" }]);
    expect((await catalog.find({ goal: "parsing library" })).items).toHaveLength(0);
  });

  it("a gone repository that comes back (starred again) is active again", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);
    fake.unstar("bob/lib-x");
    await catalog.sync();

    fake.star("bob/lib-x");
    await catalog.sync();

    expect(rows<{ status: string }>("SELECT status FROM repositories WHERE full_name = ?", "bob/lib-x")).toEqual([{ status: "active" }]);
  });
});

describe("catalog.status()", () => {
  it("AC-031: reports last sync, pending work, recent errors, API quota left and counts by origin and tier", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    const status = await catalog.status();

    expect(status.lastSync).toBe(new Date(clockMs).toISOString());
    expect(status.lastFullSync).toBe(new Date(clockMs).toISOString());
    expect(status.pending).toEqual([]);
    expect(status.errors).toEqual([]);
    expect(status.rate.remaining).toBe(5000 - fake.cost);
    expect(status.counts.byOrigin).toEqual({ toolkit: 0, owned: 2, starred: 2, external: 0 });
    expect(status.counts.byTier).toEqual({ T1: 4 });
    expect(status.counts.active).toBe(4);
    expect(status.counts.gone).toBe(0);
  });

  it("AC-031: a failed sync is listed under recent errors; a due full reconciliation is pending", async () => {
    const fake = anaAccount();
    const catalog = await synced(fake);

    fake.failNext(401);
    nextDay();
    await expect(catalog.sync()).rejects.toMatchObject({ code: "auth_failed" });

    const status = await catalog.status();
    expect(status.errors).toHaveLength(1);
    expect(status.errors[0]).toMatchObject({ source: "github", code: "auth_failed" });
    expect(status.pending).toContain("full reconciliation due");
  });

  it("AC-031: before any sync, status works and says so", async () => {
    const status = await createCatalog({ dataDir }).status();

    expect(status.lastSync).toBeNull();
    expect(status.pending).toEqual(["initial sync"]);
    expect(status.counts.active).toBe(0);
    expect(status.rate.remaining).toBeNull();
  });
});
