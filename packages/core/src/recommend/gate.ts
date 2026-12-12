import type { FeedbackEvent } from "../feedback/feedback.ts";
import type { FindItem } from "../index/search.ts";
import type { ProactivityLevel } from "../preferences/schema.ts";
import { estimateTokens, formatCompact } from "./format.ts";

/**
 * Gating of proactive suggestions (MASTER 13.3), used only by the opt-in hook (Q-17). It is pure: the caller
 * supplies the level, the search result and the recent events, so it is the same in tests and in the hook.
 */

/** Items per suggestion block. */
export const HOOK_MAX_ITEMS = 3;
/** Most tokens (`estimateTokens`) the hook may inject, header included. */
export const HOOK_MAX_TOKENS = 150;
/** The same capability is not suggested again in the same project within this time. */
export const SUGGESTION_COOLDOWN_MS = 24 * 3_600_000;
/** A rejected capability stays out of the project's suggestions this long. */
export const REJECTED_COOLDOWN_MS = 7 * 24 * 3_600_000;
/**
 * Lexical score a result needs, per level (contextual is stricter). Calibrated on the fictional catalog
 * (a real match scores 7 to 14, a stray word 1 to 3). Hybrid scores are on another scale, see `selectSuggestions`.
 */
export const MIN_SCORE = { contextual: 6, proactive: 4 } as const;
/** An item scoring below this share of the best one is left out. */
const RELATIVE_CUT = 0.4;

const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const STRONG = /\b(cri(ar|e|ando)|implement\w*|automat\w*|integr\w*|convert\w*|extra(ir|ct\w*)|junt(ar|e)|uni(r|a)|ger(ar|e)|constru(ir|a)|mont(ar|e)|scrap\w*|crawl\w*|pars(e|ing|ear)|create|build|generate|merge|combine|script|pipeline|migrat\w*|import(ar)?)\b/;
const WEAK = /\b(preciso|precisamos|quero|queria|need|want|how (do|can) i|como (eu )?(faco|posso))\b/;
const CORRECTION = /\b(fix|typo|rename|bug|corrig\w*|ajust\w*|renome\w*|erro de digitacao)\b/;
const CONCEPT = /^(o que (e|sao|significa)|what( is|'s| are| does)|why|por ?que|explain|explique|como funciona|how does|how do .* work)\b/;

/** Does this prompt look like building something, for this level? Prompts are only read here, never stored. */
export function wantsSuggestion(level: ProactivityLevel, prompt: string): boolean {
  if (level !== "contextual" && level !== "proactive") return false;
  const text = fold(prompt).trim();
  if (text === "" || text.startsWith("/")) return false;
  if (text.split(/\s+/).length < 2) return false;
  if (CONCEPT.test(text)) return false;
  const strong = STRONG.test(text);
  if (level === "proactive") return strong || !CORRECTION.test(text);
  if (strong) return true;
  return WEAK.test(text) && !CORRECTION.test(text);
}

export interface GateInput {
  level: ProactivityLevel;
  /** `FindResult.mode`: hybrid scores are small fused ranks, so only the relative cut applies there. */
  mode: "lexical" | "hybrid";
  items: readonly FindItem[];
  /** Events of the working project, any order. */
  events: readonly FeedbackEvent[];
  now: Date;
}

/** Threshold, relative cut, cooldowns and budget; best first. */
export function selectSuggestions(input: GateInput): FindItem[] {
  if (input.level !== "contextual" && input.level !== "proactive") return [];
  const now = input.now.getTime();
  const cooling = new Set<string>();
  for (const event of input.events) {
    const age = now - Date.parse(event.createdAt);
    if (event.type === "suggested" && age < SUGGESTION_COOLDOWN_MS) cooling.add(event.capabilityId);
    if (event.type === "rejected" && age < REJECTED_COOLDOWN_MS) cooling.add(event.capabilityId);
  }
  const floor = input.mode === "lexical" ? MIN_SCORE[input.level] : 0;
  const candidates = input.items.filter((item) => item.score >= floor && !item.flags.includes("suspicious"));
  const best = candidates.reduce((max, item) => Math.max(max, item.score), 0);
  return candidates
    .filter((item) => item.score >= best * RELATIVE_CUT && !cooling.has(item.id))
    .slice(0, HOOK_MAX_ITEMS);
}

/** Longest summary the hook injects per item. */
const SUMMARY_CHARS = 100;

const HEADER = "omt catalog matches for this prompt (local, unverified search of the user's repositories, stars and toolkit):";

/** The text the hook injects: facts only, within `HOOK_MAX_TOKENS`. Empty when there is nothing to say. */
export function formatHookContext(items: readonly FindItem[]): string {
  if (items.length === 0) return "";
  const clipped = items.map((item) => ({ ...item, summary: item.summary.length <= SUMMARY_CHARS ? item.summary : `${item.summary.slice(0, SUMMARY_CHARS - 1).trimEnd()}…` }));
  const lines = formatCompact({ mode: "lexical", items: clipped }, { maxTokens: HOOK_MAX_TOKENS - estimateTokens(`${HEADER}\n`) });
  return lines === "" ? "" : `${HEADER}\n${lines}`.trimEnd();
}
