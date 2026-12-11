import { OmtError } from "../errors.ts";
import type { FindQuery, FindResult } from "../index/search.ts";
import type { GoldenSet } from "./golden.ts";
import { computeMetrics, type EvalMetrics } from "./metrics.ts";

/** Results read per query: enough to rank a hit past the top 5 for MRR. */
export const EVAL_LIMIT = 10;

/** Minimums to pass; an absent one is not checked. */
export interface EvalThresholds {
  recall5?: number;
  mrr?: number;
  silence?: number;
}

export type EvalMetricName = keyof EvalThresholds;

export interface EvalBreach {
  metric: EvalMetricName;
  /** `null`: the golden set has no case that measures it. */
  value: number | null;
  min: number;
}

export interface EvalResult extends EvalMetrics {
  thresholds: EvalThresholds;
  breaches: EvalBreach[];
  passed: boolean;
}

/** Anything with `find`: the real catalog, or a stub in tests. */
export interface EvalTarget {
  find(query: FindQuery): Promise<FindResult>;
}

const NAMES: readonly EvalMetricName[] = ["recall5", "mrr", "silence"];

export async function runEval(target: EvalTarget, golden: GoldenSet, thresholds: EvalThresholds = {}): Promise<EvalResult> {
  for (const name of NAMES) {
    const min = thresholds[name];
    if (min !== undefined && !(min >= 0 && min <= 1)) throw new OmtError("invalid_input", `The minimum for ${name} must be a number from 0 to 1.`);
  }
  const cases = [];
  for (const query of golden.queries) {
    const result = await target.find({ goal: query.text, limit: EVAL_LIMIT });
    cases.push({ text: query.text, lang: query.lang, expect: query.expect, got: result.items.map((item) => item.id) });
  }
  const metrics = computeMetrics(cases);
  const breaches: EvalBreach[] = [];
  for (const name of NAMES) {
    const min = thresholds[name];
    if (min === undefined) continue;
    const value = metrics[name];
    if (value === null || value < min) breaches.push({ metric: name, value, min });
  }
  return { ...metrics, thresholds, breaches, passed: breaches.length === 0 };
}
