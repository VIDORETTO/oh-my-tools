import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { OmtError } from "../errors.ts";
import { lexicalSearch, queryTerms, termIdf, type LexicalHit, type QueryTerm } from "./lexical.ts";
import { rrf, RRF_K } from "./fusion.ts";
import { capabilitiesByRowid, vectorSearch } from "./vector.ts";
import { explain, matchedTerms } from "./why.ts";

/**
 * `find` ranking (FR-019, MASTER §13.2).
 *
 * Lexical mode (no vectors): a hit must pass the bm25 floor and match enough of the goal
 * (`LEXICAL_COVERAGE`, FD-021); score = bm25 relevance x origin weight (limited to 0.5-1.5)
 * x flag penalties.
 *
 * Hybrid mode (ADR-015): the lexical hits that pass the floor and cover enough of the
 * goal's words, and the few capabilities closest in meaning, are fused by RRF;
 * score = RRF x (k + 1) x origin weight x flag penalties, so 1 is "first in one list".
 */

/**
 * Minimum bm25 relevance. Initial value: one rare word in the README alone stays
 * out, a match in the name, summary or topics gets in. Calibrated on the golden
 * set in TK-015/TK-016.
 */
export const RELEVANCE_FLOOR = 1;
export const ORIGIN_WEIGHTS = { toolkit: 1.4, owned: 1.3, starred: 1.0, external: 0.7 } as const;
const ORIGIN_WEIGHT_MIN = 0.5;
const ORIGIN_WEIGHT_MAX = 1.5;
/** Score factors for flags; `suspicious` content loses priority (FR-018). */
export const FLAG_PENALTIES: Readonly<Record<string, number>> = { suspicious: 0.5 };

/**
 * Hybrid floors, calibrated on the author's golden set (spike S3, docs/spikes/S3-embeddings.md).
 * A lexical hit needs this share of the goal's words; unlike a bm25 floor it does not drift
 * with the size of the catalog.
 */
export const HYBRID_COVERAGE = 0.6;
/**
 * Lexical mode floor (FD-021): share of the goal's weight, by IDF, found in the name, summary
 * or topics. Rare words weigh more, so one common word cannot carry a goal about something the
 * catalog does not have. A fraction, so it does not drift with the catalog size. Calibrated on
 * the author's golden set with vectors off (docs/spikes/S3-embeddings.md).
 */
export const LEXICAL_COVERAGE = 0.25;
const STRONG_FIELDS = ["name", "summary", "topics", "notes"] as const;

/**
 * Precision mode, for unrequested suggestions (the proactive hook, FD-001). Nobody asked, so a stray word must not
 * surface anything: after dropping task words ("create", "need", "app"), the IDF-weighted share of the remaining
 * words found in the name, summary, topics or notes must reach `STRICT_COVERAGE` and at least `STRICT_MIN_TERMS`
 * distinct words must be there (README text alone never counts). A prompt with a single content word needs it matched.
 */
export const STRICT_COVERAGE = 0.5;
export const STRICT_MIN_TERMS = 2;
const TASK_WORDS = new Set(
  (
    "need needs want wants make makes build builds create creates generate generates write writes add implement implementation " +
    "app apps application project projects file files script scripts tool tools code simple new quick help please just get set " +
    "show shows done here there thing things way work works does let like also then now feature features function functions user users " +
    "preciso precisamos queria criar crie fazer faca gerar gere arquivo arquivos projeto aplicativo ferramenta codigo"
  ).split(" "),
);

/** Minimum cosine for a capability to enter by meaning. */
export const VECTOR_FLOOR = 0.35;
/** Capabilities that enter by meaning, at most: the closest few, so meaning adds without flooding. */
export const VECTOR_CANDIDATES = 5;

export const FIND_LIMIT_DEFAULT = 10;
export const FIND_LIMIT_MAX = 50;
/** bm25 candidates read before the floor and the weights. */
const CANDIDATES = 200;
const SUMMARY_MAX = 200;

export const CapabilityOriginSchema = z.enum(["toolkit", "owned", "starred", "external"]);

/** One `find` result; the CLI `--json` output and the library return the same shape (FR-020). */
export const FindItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.string(),
  origin: CapabilityOriginSchema,
  summary: z.string(),
  score: z.number(),
  why: z.array(z.string()),
  flags: z.array(z.string()),
});

export const FindResultSchema = z.object({
  mode: z.enum(["lexical", "hybrid"]),
  items: z.array(FindItemSchema),
});

export type FindItem = z.infer<typeof FindItemSchema>;
export type FindResult = z.infer<typeof FindResultSchema>;

/** The goal as a vector, for hybrid mode. */
export interface VectorQuery {
  model: string;
  vector: Float32Array;
}

/** Strict (precision) check of one candidate against the content words of the goal. */
function passesStrict(fields: Candidate["fields"], terms: readonly QueryTerm[], idf: readonly number[]): boolean {
  if (terms.length === 0) return false;
  const matched = matchedTerms(fields, terms);
  const words = new Set(STRONG_FIELDS.flatMap((field) => matched[field] ?? []));
  const hits = terms.filter((term) => words.has(term.word)).length;
  if (terms.length === 1) return hits === 1;
  return hits >= STRICT_MIN_TERMS && weightedCoverage(fields, terms, idf) >= STRICT_COVERAGE;
}

export interface FindQuery {
  goal: string;
  /** 1-50; default 10. */
  limit?: number;
}

export type Candidate = Omit<LexicalHit, "origin"> & { origin: FindItem["origin"] };

function originWeight(origin: FindItem["origin"]): number {
  return Math.min(ORIGIN_WEIGHT_MAX, Math.max(ORIGIN_WEIGHT_MIN, ORIGIN_WEIGHTS[origin]));
}

function clip(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= SUMMARY_MAX ? clean : `${clean.slice(0, SUMMARY_MAX - 1).trimEnd()}…`;
}

function weighing(candidate: Candidate) {
  const weight = originWeight(candidate.origin);
  const penalties = candidate.flags.filter((flag) => flag in FLAG_PENALTIES).map((flag) => ({ flag, factor: FLAG_PENALTIES[flag]! }));
  const factor = penalties.reduce((value, penalty) => value * penalty.factor, weight);
  return { weight, penalties, factor };
}

/** Share of the goal's terms found in any field. */
export function coverage(fields: Candidate["fields"], terms: readonly QueryTerm[]): number {
  if (terms.length === 0) return 0;
  return new Set(Object.values(matchedTerms(fields, terms)).flat()).size / terms.length;
}

/** Share of the goal's IDF weight matched in the name, summary, topics or the user's notes. */
export function weightedCoverage(fields: Candidate["fields"], terms: readonly QueryTerm[], idf: readonly number[]): number {
  const total = idf.reduce((sum, value) => sum + value, 0);
  if (total === 0) return 0;
  const matched = matchedTerms(fields, terms);
  const words = new Set(STRONG_FIELDS.flatMap((field) => matched[field] ?? []));
  return terms.reduce((sum, term, i) => sum + (words.has(term.word) ? idf[i]! : 0), 0) / total;
}

/**
 * Hybrid ranking: `lexical` in bm25 order, `byMeaning` most similar first. Each list is cut
 * by its own floor, then RRF; the origin weight and flags apply to the fused score.
 */
export function fuseCandidates(
  lexical: readonly Candidate[],
  byMeaning: readonly (Candidate & { similarity: number })[],
  terms: readonly QueryTerm[],
): FindItem[] {
  const kept = lexical.filter((candidate) => candidate.relevance >= RELEVANCE_FLOOR && coverage(candidate.fields, terms) >= HYBRID_COVERAGE);
  const close = byMeaning.filter((candidate) => candidate.similarity >= VECTOR_FLOOR).slice(0, VECTOR_CANDIDATES);
  const byId = new Map<string, Candidate>([...close, ...kept].map((candidate) => [candidate.id, candidate]));
  const similarity = new Map(close.map((candidate) => [candidate.id, candidate.similarity]));
  const fused = rrf([kept.map((candidate) => candidate.id), close.map((candidate) => candidate.id)]);
  return [...fused.entries()]
    .map(([id, value]) => {
      const candidate = byId.get(id)!;
      const { weight, penalties, factor } = weighing(candidate);
      const why = explain(candidate.fields, terms, { name: candidate.origin, weight }, penalties);
      const meaning = similarity.get(id);
      if (meaning !== undefined) why.splice(why.findIndex((line) => line.startsWith("origin: ")), 0, `meaning: close to the goal (${meaning.toFixed(2)})`);
      return {
        id,
        name: candidate.name,
        kind: candidate.kind,
        origin: candidate.origin,
        summary: clip(candidate.fields.summary),
        score: Math.round(value * (RRF_K + 1) * factor * 1000) / 1000,
        why,
        flags: candidate.flags,
      };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

/** Floor first, then weights; ties broken by id so the order is stable. */
export function rankCandidates(candidates: readonly Candidate[], terms: readonly QueryTerm[]): FindItem[] {
  return candidates
    .filter((candidate) => candidate.relevance >= RELEVANCE_FLOOR)
    .map((candidate) => {
      const weight = originWeight(candidate.origin);
      const penalties = candidate.flags.filter((flag) => flag in FLAG_PENALTIES).map((flag) => ({ flag, factor: FLAG_PENALTIES[flag]! }));
      const score = penalties.reduce((value, penalty) => value * penalty.factor, candidate.relevance * weight);
      return {
        id: candidate.id,
        name: candidate.name,
        kind: candidate.kind,
        origin: candidate.origin,
        summary: clip(candidate.fields.summary),
        score: Math.round(score * 1000) / 1000,
        why: explain(candidate.fields, terms, { name: candidate.origin, weight }, penalties),
        flags: candidate.flags,
      };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function validateFindQuery(query: FindQuery): { goal: string; limit: number } {
  const goal = typeof query.goal === "string" ? query.goal.trim() : "";
  if (goal === "") throw new OmtError("invalid_input", "The goal cannot be empty. Describe what you want to do, e.g. `omt find \"extract tables from PDF\"`.");
  const limit = query.limit ?? FIND_LIMIT_DEFAULT;
  if (!Number.isInteger(limit) || limit < 1 || limit > FIND_LIMIT_MAX) {
    throw new OmtError("invalid_input", `The limit must be an integer from 1 to ${FIND_LIMIT_MAX}.`);
  }
  return { goal, limit };
}

/**
 * Local only: reads `index.db`, never the network (AC-015). With `vector` (the goal already
 * embedded) the search is hybrid; without it, lexical (AC-017).
 */
export function search(
  db: DatabaseSync,
  query: FindQuery,
  options: { hide?: ReadonlySet<FindItem["origin"]>; vector?: VectorQuery; strict?: boolean } = {},
): FindResult {
  const { goal, limit } = validateFindQuery(query);
  const terms = queryTerms(goal);
  const visible = (hit: { origin: string }): hit is { origin: FindItem["origin"] } =>
    CapabilityOriginSchema.safeParse(hit.origin).success && !(options.hide?.has(hit.origin as FindItem["origin"]) ?? false);
  const candidates = lexicalSearch(db, terms, CANDIDATES).filter((hit): hit is Candidate => visible(hit));
  if (options.vector === undefined) {
    const idf = candidates.length === 0 ? [] : termIdf(db, terms);
    let covered: Candidate[];
    if (options.strict === true) {
      // Replaces the general floor: the share is measured over the content words only, and is much higher.
      const content = terms.filter((term) => !TASK_WORDS.has(term.word) && !TASK_WORDS.has(term.text));
      const contentIdf = candidates.length === 0 ? [] : termIdf(db, content);
      covered = candidates.filter((candidate) => passesStrict(candidate.fields, content, contentIdf));
    } else {
      covered = candidates.filter((candidate) => weightedCoverage(candidate.fields, terms, idf) >= LEXICAL_COVERAGE);
    }
    return { mode: "lexical", items: rankCandidates(covered, terms).slice(0, limit) };
  }
  // A goal with no meaningful word (only stopwords) asks for nothing; the model would still find something "close".
  if (terms.length === 0) return { mode: "hybrid", items: [] };

  // Hidden origins are dropped after the cosine scan, so read a margin past VECTOR_CANDIDATES.
  const hits = vectorSearch(db, options.vector.model, options.vector.vector, { floor: VECTOR_FLOOR, max: CANDIDATES });
  const details = capabilitiesByRowid(db, hits.map((hit) => hit.rid));
  const byMeaning = hits
    .map((hit) => {
      const candidate = details.get(hit.rid);
      return candidate === undefined ? undefined : { ...candidate, similarity: hit.similarity };
    })
    .filter((hit): hit is Candidate & { similarity: number } => hit !== undefined && visible(hit))
    .slice(0, VECTOR_CANDIDATES);
  return { mode: "hybrid", items: fuseCandidates(candidates, byMeaning, terms).slice(0, limit) };
}
