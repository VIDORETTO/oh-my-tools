import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Field, LexicalHit } from "./lexical.ts";

/**
 * Vector side of `find` (FR-017, ADR-015): one embedding per capability, stored as a
 * Float32 BLOB in `vectors` (migration 007), searched by exact cosine in JS. At the
 * catalog sizes of F1 (hundreds to a few thousand capabilities) a full scan takes
 * well under a millisecond per hundred rows, so there is no ANN index.
 */

/** Turns texts into vectors. `@oh-my-tools/embeddings` provides the real one; tests inject their own. */
export interface Embedder {
  /** Stored with each vector, so vectors of another model are never compared. */
  readonly model: string;
  embed(texts: readonly string[], role: "query" | "passage"): Promise<Float32Array[]>;
}

/** Characters of a capability given to the embedder. */
export const PASSAGE_CHARS = 1000;
const EMBED_BATCH = 64;

/**
 * The text embedded for one capability: name, summary, topics and the user's notes. The README is left
 * out: averaged in, it pulled every card toward the same generic words (spike S3).
 */
export function capabilityText(fields: Pick<Record<Field, string>, "name" | "summary" | "topics"> & Partial<Pick<Record<Field, string>, "notes">>): string {
  const topics = fields.topics.replace(/[[\]"]/g, " ").replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
  const parts = [fields.name, fields.summary, topics, fields.notes ?? ""].map((part) => part.replace(/\s+/g, " ").trim()).filter((part) => part !== "");
  return parts.join(". ").slice(0, PASSAGE_CHARS);
}

/** Cosine similarity; 0 when either vector is all zeros. */
export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function toBlob(vector: Float32Array): Uint8Array {
  return new Uint8Array(vector.buffer.slice(vector.byteOffset, vector.byteOffset + vector.byteLength));
}

function fromBlob(blob: Uint8Array): Float32Array {
  return new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
}

function readMeta(db: DatabaseSync, key: string): string | undefined {
  return (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value;
}

/**
 * Brings the vectors of `embedder.model` up to date: embeds capabilities that have no
 * vector or whose text changed, and drops vectors of capabilities that are gone.
 * Returns how many were embedded. When the catalog did not change since the last run for
 * this model (`meta.catalog_version`, migration 007), it only reads two `meta` rows: no
 * scan, no hashing, no write lock, so `find` never waits on a running sync.
 */
export async function indexVectors(db: DatabaseSync, embedder: Embedder): Promise<number> {
  const markerKey = `vectors_version:${embedder.model}`;
  // Read before the scan: a sync that commits during the embedding leaves the marker behind,
  // so the next `find` looks again.
  const version = readMeta(db, "catalog_version");
  if (version !== undefined && readMeta(db, markerKey) === version) return 0;

  const rows = db
    .prepare(
      `SELECT c.repo_node_id, c.path, s.name, s.summary, s.topics, s.notes, v.text_sha
         FROM capabilities AS c
         JOIN capability_search AS s ON s.rid = c.rowid
         LEFT JOIN vectors AS v ON v.repo_node_id = c.repo_node_id AND v.path = c.path AND v.model = ?`,
    )
    .all(embedder.model) as { repo_node_id: string; path: string; name: string; summary: string; topics: string; notes: string; text_sha: string | null }[];

  const pending = rows
    .map((row) => {
      const text = capabilityText(row);
      return { key: row, text, sha: sha(text), current: row.text_sha };
    })
    .filter((row) => row.sha !== row.current);

  const vectors: Float32Array[] = [];
  for (let i = 0; i < pending.length; i += EMBED_BATCH) {
    vectors.push(...(await embedder.embed(pending.slice(i, i + EMBED_BATCH).map((row) => row.text), "passage")));
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const upsert = db.prepare(
      `INSERT INTO vectors (repo_node_id, path, model, text_sha, dim, data) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (repo_node_id, path, model) DO UPDATE SET text_sha = excluded.text_sha, dim = excluded.dim, data = excluded.data`,
    );
    pending.forEach((row, i) => {
      const vector = vectors[i]!;
      upsert.run(row.key.repo_node_id, row.key.path, embedder.model, row.sha, vector.length, toBlob(vector));
    });
    db.prepare(
      `DELETE FROM vectors WHERE model = ? AND NOT EXISTS
         (SELECT 1 FROM capabilities AS c WHERE c.repo_node_id = vectors.repo_node_id AND c.path = vectors.path)`,
    ).run(embedder.model);
    if (version !== undefined) {
      db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(markerKey, version);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return pending.length;
}

export interface VectorHit {
  /** `capabilities.rowid`. */
  rid: number;
  similarity: number;
}

/** Active capabilities with a vector of `model`, most similar first, at least `floor`, at most `max`. */
export function vectorSearch(db: DatabaseSync, model: string, query: Float32Array, options: { floor: number; max: number }): VectorHit[] {
  const rows = db
    .prepare(
      `SELECT c.rowid AS rid, v.data
         FROM vectors AS v
         JOIN capabilities AS c ON c.repo_node_id = v.repo_node_id AND c.path = v.path
         JOIN repositories AS r ON r.node_id = c.repo_node_id
        WHERE v.model = ? AND r.status = 'active'`,
    )
    .all(model) as { rid: number; data: Uint8Array }[];
  return rows
    .map((row) => ({ rid: row.rid, similarity: cosine(query, fromBlob(row.data)) }))
    .filter((hit) => hit.similarity >= options.floor)
    .sort((a, b) => b.similarity - a.similarity || a.rid - b.rid)
    .slice(0, options.max);
}

/** The capabilities behind `rids`, in the shape of a lexical hit (relevance 0), so both sides rank together. */
export function capabilitiesByRowid(db: DatabaseSync, rids: readonly number[]): Map<number, LexicalHit> {
  const out = new Map<number, LexicalHit>();
  if (rids.length === 0) return out;
  const rows = db
    .prepare(
      `SELECT c.rowid AS rid, c.id, c.name, c.kind, c.origin, c.flags,
              s.name AS f_name, s.summary AS f_summary, s.topics AS f_topics, s.readme AS f_readme, s.notes AS f_notes
         FROM capabilities AS c
         JOIN capability_search AS s ON s.rid = c.rowid
        WHERE c.rowid IN (${rids.map(() => "?").join(", ")})`,
    )
    .all(...rids) as { rid: number; id: string; name: string; kind: string; origin: string; flags: string; f_name: string; f_summary: string; f_topics: string; f_readme: string; f_notes: string }[];
  for (const row of rows) {
    out.set(row.rid, {
      id: row.id,
      name: row.name,
      kind: row.kind,
      origin: row.origin,
      flags: JSON.parse(row.flags) as string[],
      relevance: 0,
      fields: { name: row.f_name, summary: row.f_summary, topics: row.f_topics, readme: row.f_readme, notes: row.f_notes },
    });
  }
  return out;
}
