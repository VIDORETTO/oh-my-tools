import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, FindResultSchema, isOmtError, type Catalog, type FindItem } from "@oh-my-tools/core";
import { ORIGIN_WEIGHTS, RELEVANCE_FLOOR, rankCandidates, type Candidate } from "../src/index/search.ts";
import { loadFictionalCatalog } from "./fixtures/catalog-fictional/load.ts";

let dataDir: string;
let catalog: Catalog;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-find-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
  catalog = createCatalog({ dataDir });
});

afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dataDir, { recursive: true, force: true });
});

const ids = (items: FindItem[]) => items.map((item) => item.id);
const byId = (items: FindItem[], id: string) => items.find((item) => item.id === id);

describe("catalog.find — relevance (US-003)", () => {
  it("AC-012: finds the PT toolkit item and the EN star for an EN goal, each with origin and why", async () => {
    const result = await catalog.find({ goal: "extract tables from PDF invoices" });
    const top5 = ids(result.items.slice(0, 5));
    expect(top5).toContain("gh:ana/toolkit#tools/pdf-extract");
    expect(top5).toContain("gh:ds4sd/docling#");
    for (const id of ["gh:ana/toolkit#tools/pdf-extract", "gh:ds4sd/docling#"]) {
      const item = byId(result.items, id)!;
      expect(["toolkit", "starred"]).toContain(item.origin);
      expect(item.why.some((reason) => /^(name|summary|topics|readme): /.test(reason))).toBe(true);
      expect(item.why.some((reason) => reason.startsWith("origin: "))).toBe(true);
    }
    const toolkitWhy = byId(result.items, "gh:ana/toolkit#tools/pdf-extract")!.why.join(" | ");
    expect(toolkitWhy).toContain("name: extract, pdf");
    expect(byId(result.items, "gh:ds4sd/docling#")!.why.join(" | ")).toMatch(/summary: [^|]*tables/);
  });

  it("AC-014: matches without accents and regardless of case", async () => {
    const result = await catalog.find({ goal: "EXTRACAO de tabelas" });
    expect(ids(result.items)).toContain("gh:ana/planilhas#");
  });

  it("AC-016: returns an empty list when nothing is relevant", async () => {
    const result = await catalog.find({ goal: "receita de bolo de cenoura" });
    expect(result.items).toEqual([]);
  });

  it("FD-021: a goal whose rare words match nothing stays silent, even if one common word matches", async () => {
    const result = await catalog.find({ goal: "receita de bolo de cenoura em json" });
    expect(result).toEqual({ mode: "lexical", items: [] });
  });

  it("FD-021: one common word out of three is not enough", async () => {
    // "asciinema" and "player" appear in no card; "terminal" is in three summaries.
    const result = await catalog.find({ goal: "asciinema player terminal" });
    expect(result.items).toEqual([]);
  });

  it("a goal made only of stopwords finds nothing instead of everything", async () => {
    expect((await catalog.find({ goal: "the of and de para" })).items).toEqual([]);
  });

  it("AC-018: a highly relevant star ranks above a barely relevant toolkit item", async () => {
    // FD-021: the toolkit's notes-hub, which mentions merging PDFs only in its README, is now
    // below the coverage floor; pdf-extract ("pdf" in its name, x1.4) is the barely relevant toolkit item.
    const result = await catalog.find({ goal: "pdf merge" });
    const order = ids(result.items);
    const star = order.indexOf("gh:paper/pdf-merge#");
    const toolkit = order.indexOf("gh:ana/toolkit#tools/pdf-extract");
    expect(star).toBe(0);
    expect(toolkit).toBeGreaterThan(star);
  });

  it("AC-037 (ranking): a suspicious twin ranks below the clean one and shows the flag", async () => {
    const result = await catalog.find({ goal: "format json" });
    const order = ids(result.items);
    expect(order.indexOf("gh:alice/jsonfmt#")).toBeLessThan(order.indexOf("gh:mallory/jsonfmt#"));
    const suspicious = byId(result.items, "gh:mallory/jsonfmt#")!;
    expect(suspicious.flags).toContain("suspicious");
    expect(suspicious.why.join(" | ")).toContain("suspicious");
    expect(byId(result.items, "gh:alice/jsonfmt#")!.flags).not.toContain("suspicious");
  });

  it("leaves out repositories that are gone", async () => {
    const result = await catalog.find({ goal: "pdf tables" });
    expect(ids(result.items)).not.toContain("gh:old/pdf-gone#");
  });
});

describe("catalog.find — output and limits", () => {
  it("returns the documented shape in lexical mode, ordered by score", async () => {
    const result = await catalog.find({ goal: "pdf" });
    expect(FindResultSchema.parse(result)).toEqual(result);
    expect(result.mode).toBe("lexical");
    const scores = result.items.map((item) => item.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("honours the limit", async () => {
    const result = await catalog.find({ goal: "pdf", limit: 2 });
    expect(result.items).toHaveLength(2);
  });

  it.each([
    [{ goal: "   " }],
    [{ goal: "pdf", limit: 0 }],
    [{ goal: "pdf", limit: 51 }],
    [{ goal: "pdf", limit: 2.5 }],
  ])("rejects invalid input %j with invalid_input", async (query) => {
    const error = await catalog.find(query).catch((caught: unknown) => caught);
    expect(isOmtError(error) && error.code).toBe("invalid_input");
  });

  it("AC-015: gives the same items and order with the network unavailable", async () => {
    const online = await catalog.find({ goal: "extract tables from PDF invoices" });
    const fetchSpy = vi.fn(() => {
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fetchSpy);
    const offline = await catalog.find({ goal: "extract tables from PDF invoices" });
    expect(offline).toEqual(online);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("rankCandidates — floor and origin weight (AC-018, FR-019)", () => {
  const candidate = (id: string, origin: Candidate["origin"], relevance: number, flags: string[] = []): Candidate => ({
    id,
    name: id,
    kind: "repository",
    origin,
    flags,
    relevance,
    fields: { name: "", summary: "", topics: "", readme: "", notes: "" },
  });

  it("drops items below the floor before any origin weight, so a boost never lifts them in", () => {
    const ranked = rankCandidates([candidate("toolkit", "toolkit", RELEVANCE_FLOOR * 0.9), candidate("star", "starred", RELEVANCE_FLOOR * 1.1)], []);
    expect(ranked.map((item) => item.id)).toEqual(["star"]);
  });

  it("keeps the origin weight within 0.5-1.5: a much more relevant star beats a toolkit item", () => {
    const ranked = rankCandidates([candidate("toolkit", "toolkit", 2), candidate("star", "starred", 4)], []);
    expect(ranked.map((item) => item.id)).toEqual(["star", "toolkit"]);
    expect(ORIGIN_WEIGHTS.toolkit).toBe(1.4);
    expect(ORIGIN_WEIGHTS.owned).toBe(1.3);
    expect(ORIGIN_WEIGHTS.starred).toBe(1);
    expect(ORIGIN_WEIGHTS.external).toBe(0.7);
  });

  it("lets the origin weight decide between equally relevant items", () => {
    const ranked = rankCandidates([candidate("star", "starred", 3), candidate("toolkit", "toolkit", 3)], []);
    expect(ranked.map((item) => item.id)).toEqual(["toolkit", "star"]);
  });
});

describe("lexical index upkeep", () => {
  it("indexes the capabilities of a catalog created at schema version 2 when it is opened", async () => {
    const db = new DatabaseSync(join(dataDir, "index.db"));
    try {
      // Back to the state migration 002 left: no lexical index, schema version 2.
      db.exec(`DROP TABLE notes; DROP TABLE events; DROP TRIGGER capabilities_fts_insert; DROP TRIGGER capabilities_fts_delete;
               DROP TRIGGER capabilities_fts_update_old; DROP TRIGGER capabilities_fts_update_new;
               DROP TABLE fts_capabilities; DROP VIEW capability_search;
               DROP TABLE capability_aliases; DROP TABLE vectors; ALTER TABLE sync_state DROP COLUMN hint; ALTER TABLE sync_state DROP COLUMN last_full;
               ALTER TABLE repositories DROP COLUMN t2_version; ALTER TABLE repositories DROP COLUMN t2_oid; ALTER TABLE repositories DROP COLUMN tree_etag;
               DELETE FROM schema_migrations WHERE name LIKE '003%' OR name LIKE '004%' OR name LIKE '005%' OR name LIKE '006%' OR name LIKE '007%' OR name LIKE '008%';
               UPDATE meta SET value = '2' WHERE key = 'schema_version';`);
    } finally {
      db.close();
    }
    const result = await createCatalog({ dataDir }).find({ goal: "format json" });
    expect(ids(result.items)).toEqual(["gh:alice/jsonfmt#", "gh:mallory/jsonfmt#"]);
  });

  it("follows card updates and deletions", async () => {
    const db = new DatabaseSync(join(dataDir, "index.db"));
    try {
      const card = JSON.stringify({ name: "screen-gif", description: "Capture terminal sessions as asciicast files.", topics: [] });
      db.prepare("UPDATE capabilities SET card = ? WHERE id = 'gh:pixel/screen-gif#'").run(card);
    } finally {
      db.close();
    }
    expect(ids((await catalog.find({ goal: "asciicast" })).items)).toEqual(["gh:pixel/screen-gif#"]);
    expect(ids((await catalog.find({ goal: "record" })).items)).not.toContain("gh:pixel/screen-gif#");

    const again = new DatabaseSync(join(dataDir, "index.db"));
    try {
      again.prepare("DELETE FROM capabilities WHERE id = 'gh:pixel/screen-gif#'").run();
    } finally {
      again.close();
    }
    expect((await catalog.find({ goal: "asciicast" })).items).toEqual([]);
  });
});
