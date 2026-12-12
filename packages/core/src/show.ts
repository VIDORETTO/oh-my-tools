import type { CapabilityOrigin } from "./catalog.ts";
import { OmtError } from "./errors.ts";
import type { CapabilityUsage, UsageCommand } from "./extract/usage.ts";
import type { CatalogRepo, ResolvedCapability } from "./store/catalog-repo.ts";

/**
 * `omt show` (FR-022, US-005): a capability in three levels. `summary` says what
 * it is; `usage` adds install and run commands derived from its manifests, each
 * with `file@sha` evidence; `full` adds the whole card, its provenance and flags.
 * Every text here was sanitized when the card was built (FR-018).
 */

export type ShowLevel = "summary" | "usage" | "full";
export const SHOW_LEVELS: readonly ShowLevel[] = ["summary", "usage", "full"];

export interface ShowProvenance {
  /** Source adapter id, e.g. `github`. */
  source: string;
  tier: string;
  /** Commit the card was extracted at. */
  sha: string | null;
  extractedAt: string;
}

export interface ShownCapability {
  level: ShowLevel;
  /** What was asked; `id` differs when an old id (rename, transfer) resolved through its alias (FR-025). */
  requestedId: string;
  id: string;
  name: string;
  kind: string;
  origin: CapabilityOrigin;
  tier: string;
  status: "active" | "gone";
  /** Capability and repository flags, e.g. `archived`, `fork`, `suspicious`, `owner_changed`. */
  flags: string[];
  summary: string | null;
  /** `usage` and `full`. Empty lists when no manifest gave a command. */
  usage?: CapabilityUsage;
  /** `full` only. */
  provenance?: ShowProvenance;
  /** `full` only: the stored card. */
  card?: unknown;
}

/** At most this many "did you mean" ids. */
const MAX_SUGGESTIONS = 5;

type Card = Record<string, unknown> | null;

function cardOf(found: ResolvedCapability): Card {
  return typeof found.card === "object" && found.card !== null ? (found.card as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function summaryOf(card: Card): string | null {
  const readme = card?.["readme"] as { firstParagraph?: unknown } | null | undefined;
  return text(card?.["summary"]) ?? text(card?.["description"]) ?? text(readme?.firstParagraph);
}

function commands(value: unknown): UsageCommand[] {
  return Array.isArray(value) ? (value as UsageCommand[]) : [];
}

/** T1 cards and T2 cards built before `usage` existed have none: no command, never a guess. */
function usageOf(card: Card): CapabilityUsage {
  const usage = card?.["usage"] as { install?: unknown; run?: unknown } | undefined;
  return { install: commands(usage?.install), run: commands(usage?.run) };
}

function provenanceOf(found: ResolvedCapability, card: Card): ShowProvenance {
  const provenance = (card?.["provenance"] ?? null) as { headOid?: unknown; observedAt?: unknown } | null;
  const sha = found.tier === "T2" ? found.t2Oid : (text(provenance?.headOid) ?? found.headOid);
  return { source: found.sourceId, tier: found.tier, sha, extractedAt: text(provenance?.observedAt) ?? found.updatedAt };
}

export function showCapability(found: ResolvedCapability, requestedId: string, level: ShowLevel): ShownCapability {
  const card = cardOf(found);
  const shown: ShownCapability = {
    level,
    requestedId,
    id: found.id,
    name: found.name,
    kind: found.kind,
    origin: found.origin,
    tier: found.tier,
    status: found.status,
    flags: [...new Set([...found.flags, ...found.repoFlags])],
    summary: summaryOf(card),
  };
  if (level === "summary") return shown;
  shown.usage = usageOf(card);
  if (level === "usage") return shown;
  shown.provenance = provenanceOf(found, card);
  shown.card = found.card;
  return shown;
}

/** Looks a capability up and shapes it for `level`; an unknown id throws `capability_not_found` with close ids (AC-035). */
export function show(repo: CatalogRepo, id: string, level: ShowLevel): ShownCapability {
  const found = repo.resolveCapability(id);
  if (found) return showCapability(found, id, level);
  const suggestions = suggestIds(id, repo.listCapabilityIds());
  const didYouMean = suggestions.length > 0 ? ` Did you mean ${suggestions.join(", ")}?` : "";
  throw new OmtError("capability_not_found", `No capability has the id ${id}.${didYouMean}`, {
    hint: "Search with `omt find <goal>` to get valid ids.",
    suggestions,
  });
}

/** Ids within a small edit distance of `id` (case-insensitive), closest first. */
export function suggestIds(id: string, candidates: readonly string[]): string[] {
  const wanted = id.toLowerCase();
  const limit = Math.max(2, Math.floor(wanted.length / 10));
  return candidates
    .map((candidate) => ({ candidate, distance: editDistance(wanted, candidate.toLowerCase(), limit) }))
    .filter(({ distance }) => distance <= limit)
    .sort((a, b) => a.distance - b.distance || a.candidate.localeCompare(b.candidate))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ candidate }) => candidate);
}

/** Levenshtein distance; returns `limit + 1` as soon as it must exceed `limit`. */
function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const value = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length]!;
}
