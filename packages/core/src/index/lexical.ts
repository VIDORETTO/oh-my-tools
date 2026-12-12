import type { DatabaseSync } from "node:sqlite";

/**
 * Lexical side of `find` (FR-016): turns a free-text goal into an FTS5 query over
 * `fts_capabilities` (migration 003) and ranks with bm25 weights per field.
 */

/** bm25 weights, in column order: name, summary, topics, readme (plan, item 8) and the user's notes (migration 008). */
export const FIELD_WEIGHTS = { name: 10, summary: 5, topics: 3, readme: 1, notes: 5 } as const;
export type Field = keyof typeof FIELD_WEIGHTS;
export const FIELDS = Object.keys(FIELD_WEIGHTS) as Field[];

export interface QueryTerm {
  /** The word as typed, folded (shown in `why`). */
  word: string;
  /** What is matched: the word, or its singular stem. */
  text: string;
  /** Prefix match, for terms of 4+ letters. */
  prefix: boolean;
}

/** Words that would match almost any README in EN or PT; dropped from the goal. */
const STOPWORDS = new Set(
  (
    "a an and are as at be by can do for from how i in into is it me my of on or our some that the this to use using want we with you your " +
    "ao aos as com como da das de do dos e em eu meu minha na nas no nos o os ou para pela pelo por pra quero que se sem um uma umas uns usar"
  ).split(" "),
);

/** Case and accent folding, as `unicode61 remove_diacritics 2` does. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
}

export function tokenize(text: string): string[] {
  return fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * Goal → distinct terms, stopwords and 1-letter tokens dropped. A trailing plural
 * `s` is dropped on words of 5+ letters so "tables" also matches "table"; terms of
 * 4+ letters match as prefixes ("extract" → "extraction").
 */
export function queryTerms(goal: string): QueryTerm[] {
  const terms: QueryTerm[] = [];
  const seen = new Set<string>();
  for (const word of tokenize(goal)) {
    if (word.length < 2 || STOPWORDS.has(word)) continue;
    const text = word.length >= 5 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
    if (seen.has(text)) continue;
    seen.add(text);
    terms.push({ word, text, prefix: text.length >= 4 });
  }
  return terms;
}

/** Terms combined with OR; every term is quoted, so the goal never reaches FTS5 syntax. */
export function ftsQuery(terms: readonly QueryTerm[]): string {
  return terms.map((term) => `"${term.text}"${term.prefix ? "*" : ""}`).join(" OR ");
}

export function termMatches(term: QueryTerm, token: string): boolean {
  return term.prefix ? token.startsWith(term.text) : token === term.text;
}

export interface LexicalHit {
  id: string;
  name: string;
  kind: string;
  origin: string;
  flags: string[];
  /** Positive bm25 relevance (higher is better). */
  relevance: number;
  fields: Record<Field, string>;
}

/** Up to `max` active capabilities matching any term, best bm25 first. */
export function lexicalSearch(db: DatabaseSync, terms: readonly QueryTerm[], max: number): LexicalHit[] {
  if (terms.length === 0) return [];
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.kind, c.origin, c.flags,
              s.name AS f_name, s.summary AS f_summary, s.topics AS f_topics, s.readme AS f_readme, s.notes AS f_notes,
              -bm25(fts_capabilities, ${FIELDS.map((field) => FIELD_WEIGHTS[field]).join(", ")}) AS relevance
         FROM fts_capabilities
         JOIN capabilities AS c ON c.rowid = fts_capabilities.rowid
         JOIN repositories AS r ON r.node_id = c.repo_node_id
         JOIN capability_search AS s ON s.rid = c.rowid
        WHERE fts_capabilities MATCH ? AND r.status = 'active'
        ORDER BY relevance DESC
        LIMIT ?`,
    )
    .all(ftsQuery(terms), max) as unknown as {
    id: string;
    name: string;
    kind: string;
    origin: string;
    flags: string;
    f_name: string;
    f_summary: string;
    f_topics: string;
    f_readme: string;
    f_notes: string;
    relevance: number;
  }[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    origin: row.origin,
    flags: JSON.parse(row.flags) as string[],
    relevance: row.relevance,
    fields: { name: row.f_name, summary: row.f_summary, topics: row.f_topics, readme: row.f_readme, notes: row.f_notes },
  }));
}

/**
 * Inverse document frequency of each term over the catalog, as bm25 computes it
 * (ln((N - n + 0.5) / (n + 0.5) + 1)). A word found in no capability gets the highest weight.
 */
export function termIdf(db: DatabaseSync, terms: readonly QueryTerm[]): number[] {
  const total = (db.prepare("SELECT count(*) AS n FROM capabilities").get() as { n: number }).n;
  const count = db.prepare("SELECT count(*) AS n FROM fts_capabilities WHERE fts_capabilities MATCH ?");
  return terms.map((term) => {
    const n = (count.get(ftsQuery([term])) as { n: number }).n;
    return Math.log((total - n + 0.5) / (n + 0.5) + 1);
  });
}
