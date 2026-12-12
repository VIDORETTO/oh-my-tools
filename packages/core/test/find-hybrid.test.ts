import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, MODELS_DIR, type CreateCatalogOptions, type Embedder, type FindItem } from "@oh-my-tools/core";
import { queryTerms } from "../src/index/lexical.ts";
import { loadFictionalCatalog } from "./fixtures/catalog-fictional/load.ts";

/**
 * Hybrid `find` (FR-017, FR-019; ADR-015) on the fictional catalog. The real model runs in
 * `npm run eval:local`; here a deterministic `HashEmbedder` stands in for it, so nothing is
 * downloaded. It hashes the goal's content words (the lexical terms: no stopwords, plural
 * folded) into buckets, after mapping a few words onto a shared meaning, the way a
 * multilingual model places translations and related words close together. With the real
 * model on this fixture: screen-gif 0.65 for the PT goal, docling 0.41 for the invoices goal.
 */
const MEANING: Record<string, string> = {
  gravar: "record",
  tela: "screen",
  gerar: "export",
  invoice: "document",
};

class HashEmbedder implements Embedder {
  readonly model: string;
  readonly dim: number;
  readonly calls: { texts: readonly string[]; role: "query" | "passage" }[] = [];
  constructor(dim = 256, model = "hash-test") {
    this.dim = dim;
    this.model = model;
  }

  async embed(texts: readonly string[], role: "query" | "passage"): Promise<Float32Array[]> {
    this.calls.push({ texts, role });
    return texts.map((text) => {
      const vector = new Float32Array(this.dim);
      for (const term of queryTerms(text)) {
        const word = MEANING[term.text] ?? term.text;
        let hash = 2166136261;
        for (const char of word) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
        vector[(hash >>> 0) % this.dim]! += 1;
      }
      return vector;
    });
  }
}

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-find-hybrid-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

const ids = (items: FindItem[]) => items.map((item) => item.id);
const catalogWith = (options: Partial<CreateCatalogOptions>) => createCatalog({ dataDir, ...options });

describe("catalog.find — hybrid search (FR-017, FR-019)", () => {
  it("AC-013: a PT goal finds the EN star that records the screen to GIF, in the top 5", async () => {
    const result = await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "gravar a tela e gerar GIF" });
    expect(result.mode).toBe("hybrid");
    expect(ids(result.items.slice(0, 5))).toContain("gh:pixel/screen-gif#");
  });

  it("AC-012 (hybrid): the TK-006 example still finds the PT toolkit item and the EN star, each with origin and why", async () => {
    const result = await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "extract tables from PDF invoices" });
    expect(result.mode).toBe("hybrid");
    const top5 = ids(result.items.slice(0, 5));
    expect(top5).toContain("gh:ana/toolkit#tools/pdf-extract");
    expect(top5).toContain("gh:ds4sd/docling#");
    for (const item of result.items.filter((i) => ["gh:ana/toolkit#tools/pdf-extract", "gh:ds4sd/docling#"].includes(i.id))) {
      expect(item.why.some((reason) => /^(name|summary|topics|readme|meaning): /.test(reason))).toBe(true);
      expect(item.why.some((reason) => reason.startsWith("origin: "))).toBe(true);
    }
    expect(result.items.find((i) => i.id === "gh:ana/toolkit#tools/pdf-extract")!.why.join(" | ")).toContain("name: extract, pdf");
  });

  it("a capability found by meaning says so in `why`, before the origin", async () => {
    const result = await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "gravar a tela e gerar GIF" });
    const why = result.items.find((item) => item.id === "gh:pixel/screen-gif#")!.why;
    const meaning = why.findIndex((reason) => /^meaning: close to the goal \(0\.\d\d\)$/.test(reason));
    expect(meaning).toBeGreaterThanOrEqual(0);
    expect(meaning).toBeLessThan(why.findIndex((reason) => reason.startsWith("origin: ")));
  });

  it("AC-037 (hybrid): the origin weight and the suspicious flag still apply after the fusion", async () => {
    const result = await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "format json" });
    const order = ids(result.items);
    expect(order.indexOf("gh:alice/jsonfmt#")).toBeLessThan(order.indexOf("gh:mallory/jsonfmt#"));
    expect(result.items.find((item) => item.id === "gh:mallory/jsonfmt#")!.why.join(" | ")).toContain("flag: suspicious (x0.5)");
  });

  it("a goal made only of stopwords finds nothing, even when the model finds everything close", async () => {
    const flat: Embedder = { model: "flat", embed: async (texts) => texts.map(() => new Float32Array([1, 1, 1])) };
    const result = await catalogWith({ embedder: flat }).find({ goal: "the of and de para" });
    expect(result).toEqual({ mode: "hybrid", items: [] });
  });

  it("AC-016 (hybrid): stays silent when nothing is relevant", async () => {
    const result = await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "receita de bolo de cenoura" });
    expect(result).toEqual({ mode: "hybrid", items: [] });
  });
});

describe("catalog.find — back to lexical (AC-017, OT-006)", () => {
  const goal = "extract tables from PDF invoices";
  const lexicalIds = async () => ids((await catalogWith({ embedder: null }).find({ goal })).items);

  it("index.vectors = false in config.toml: lexical mode, the embedder is never called", async () => {
    writeFileSync(join(dataDir, "config.toml"), "[index]\nvectors = false\n");
    const embedder = new HashEmbedder();
    const result = await catalogWith({ embedder }).find({ goal });
    expect(result.mode).toBe("lexical");
    expect(ids(result.items)).toEqual(await lexicalIds());
    expect(embedder.calls).toEqual([]);
  });

  it("the embeddings package cannot be imported: lexical mode, no error", async () => {
    const loadEmbeddings = vi.fn(async () => {
      throw Object.assign(new Error("Cannot find package '@oh-my-tools/embeddings'"), { code: "ERR_MODULE_NOT_FOUND" });
    });
    const result = await catalogWith({ loadEmbeddings }).find({ goal });
    expect(loadEmbeddings).toHaveBeenCalled();
    expect(result.mode).toBe("lexical");
    expect(ids(result.items)).toEqual(await lexicalIds());
  });

  it("the package is there but the model was never downloaded: lexical mode, nothing fetched", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("no network in tests");
    });
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const result = await catalogWith({}).find({ goal });
      expect(result.mode).toBe("lexical");
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(existsSync(join(dataDir, MODELS_DIR))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the embedder fails while embedding: lexical mode, no error", async () => {
    const broken: Embedder = {
      model: "broken",
      embed: async () => {
        throw new Error("model file is corrupt");
      },
    };
    const result = await catalogWith({ embedder: broken }).find({ goal });
    expect(result.mode).toBe("lexical");
    expect(ids(result.items)).toEqual(await lexicalIds());
  });
});

describe("vector index upkeep (FR-017)", () => {
  const passages = (embedder: HashEmbedder) => embedder.calls.filter((call) => call.role === "passage").flatMap((call) => call.texts);
  const vectorRows = () => {
    const db = new DatabaseSync(join(dataDir, "index.db"));
    try {
      return db.prepare("SELECT repo_node_id, path, model, dim, length(data) AS bytes FROM vectors ORDER BY repo_node_id, path").all() as {
        repo_node_id: string;
        path: string;
        model: string;
        dim: number;
        bytes: number;
      }[];
    } finally {
      db.close();
    }
  };

  it("embeds every capability once, as Float32 BLOBs of its model, and only the goal afterwards", async () => {
    const embedder = new HashEmbedder();
    const catalog = catalogWith({ embedder });
    await catalog.find({ goal: "merge pdf files" });
    const rows = vectorRows();
    const db = new DatabaseSync(join(dataDir, "index.db"));
    const count = (db.prepare("SELECT count(*) AS n FROM capabilities").get() as { n: number }).n;
    db.close();
    expect(rows).toHaveLength(count);
    expect(passages(embedder)).toHaveLength(count);
    for (const row of rows) expect(row).toMatchObject({ model: "hash-test", dim: 256, bytes: 256 * 4 });

    embedder.calls.length = 0;
    await catalog.find({ goal: "format json" });
    expect(embedder.calls).toEqual([{ texts: ["format json"], role: "query" }]);
  });

  it("re-embeds only a capability whose card changed, and drops the vector of one that is gone", async () => {
    const embedder = new HashEmbedder();
    const catalog = catalogWith({ embedder });
    await catalog.find({ goal: "record the screen" });
    const db = new DatabaseSync(join(dataDir, "index.db"));
    try {
      const card = JSON.stringify({ name: "screen-gif", description: "Capture terminal sessions as asciicast files.", topics: [] });
      db.prepare("UPDATE capabilities SET card = ? WHERE id = 'gh:pixel/screen-gif#'").run(card);
      db.prepare("DELETE FROM capabilities WHERE id = 'gh:pixel/color-pick#'").run();
    } finally {
      db.close();
    }
    embedder.calls.length = 0;
    const result = await catalog.find({ goal: "asciicast" });
    expect(passages(embedder)).toEqual(["screen-gif. Capture terminal sessions as asciicast files."]);
    expect(ids(result.items)).toEqual(["gh:pixel/screen-gif#"]);
    expect(vectorRows().some((row) => row.repo_node_id === "R_color")).toBe(false);
  });

  it("an unchanged catalog is not re-read or written: find stays hybrid while a sync holds the write lock", async () => {
    const embedder = new HashEmbedder();
    const catalog = catalogWith({ embedder });
    await catalog.find({ goal: "format json" });
    embedder.calls.length = 0;

    const sync = new DatabaseSync(join(dataDir, "index.db"));
    sync.exec("PRAGMA busy_timeout = 0");
    sync.exec("BEGIN IMMEDIATE");
    try {
      const started = performance.now();
      const result = await catalog.find({ goal: "format json" });
      expect(result.mode).toBe("hybrid");
      expect(ids(result.items)[0]).toBe("gh:alice/jsonfmt#");
      expect(performance.now() - started).toBeLessThan(1000);
      expect(embedder.calls).toEqual([{ texts: ["format json"], role: "query" }]);
    } finally {
      sync.exec("ROLLBACK");
      sync.close();
    }
  });

  it("after a sync adds, changes and removes capabilities, the next find embeds exactly those", async () => {
    const embedder = new HashEmbedder();
    const catalog = catalogWith({ embedder });
    await catalog.find({ goal: "format json" });
    const db = new DatabaseSync(join(dataDir, "index.db"));
    try {
      db.prepare(
        `INSERT INTO capabilities (repo_node_id, path, id, kind, name, origin, tier, flags, card, card_sha, updated_at)
         VALUES ('R_color', 'tools/eyedrop', 'gh:pixel/color-pick#tools/eyedrop', 'cli', 'eyedrop', 'starred', 'T2', '[]', ?, 'sha-new', '2026-12-10T00:00:00.000Z')`,
      ).run(JSON.stringify({ name: "eyedrop", summary: "Sample a pixel color.", topics: [] }));
      db.prepare("UPDATE capabilities SET card = ? WHERE id = 'gh:alice/jsonfmt#'").run(JSON.stringify({ name: "jsonfmt", description: "Pretty print JSON.", topics: [] }));
      db.prepare("DELETE FROM capabilities WHERE id = 'gh:web/http-get#'").run();
    } finally {
      db.close();
    }
    embedder.calls.length = 0;
    await catalog.find({ goal: "format json" });
    expect(passages(embedder).sort()).toEqual(["eyedrop. Sample a pixel color.", "jsonfmt. Pretty print JSON."]);
    expect(vectorRows().some((row) => row.repo_node_id === "R_http")).toBe(false);
    expect(vectorRows().some((row) => row.path === "tools/eyedrop")).toBe(true);

    embedder.calls.length = 0;
    await catalog.find({ goal: "format json" });
    expect(passages(embedder)).toEqual([]);
  });

  it("a different model embeds its own vectors and never compares with another model's", async () => {
    await catalogWith({ embedder: new HashEmbedder() }).find({ goal: "format json" });
    const other = new HashEmbedder(128, "hash-other");
    const result = await catalogWith({ embedder: other }).find({ goal: "format json" });
    expect(result.mode).toBe("hybrid");
    expect(new Set(vectorRows().map((row) => `${row.model}:${row.dim}`))).toEqual(new Set(["hash-test:256", "hash-other:128"]));
    expect(ids(result.items)[0]).toBe("gh:alice/jsonfmt#");
  });
});
