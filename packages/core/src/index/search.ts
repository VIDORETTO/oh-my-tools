import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { OmtError } from "../errors.ts";
import { lexicalSearch, queryTerms, type LexicalHit, type QueryTerm } from "./lexical.ts";
import { explain } from "./why.ts";

/**
 * `find` ranking (FR-019, MASTER §13.2), lexical only for now (vectors and RRF: TK-016):
 * relevance below the floor is dropped; above it,
 * score = relevance x origin weight (limited to 0.5-1.5) x flag penalties.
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

/** Local only: reads `index.db`, never the network (AC-015). */
export function search(db: DatabaseSync, query: FindQuery, options: { hide?: ReadonlySet<FindItem["origin"]> } = {}): FindResult {
  const { goal, limit } = validateFindQuery(query);
  const terms = queryTerms(goal);
  const hits = lexicalSearch(db, terms, CANDIDATES);
  const candidates = hits.filter(
    (hit): hit is Candidate => CapabilityOriginSchema.safeParse(hit.origin).success && !(options.hide?.has(hit.origin as FindItem["origin"]) ?? false),
  );
  return { mode: "lexical", items: rankCandidates(candidates, terms).slice(0, limit) };
}
