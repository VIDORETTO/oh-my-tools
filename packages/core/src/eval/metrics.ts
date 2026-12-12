/**
 * Retrieval metrics over a golden set (FR-023, MASTER §19.2). Pure: takes what `find` returned, never calls it.
 * Recall@5 and MRR count only queries with an expected capability; silence counts only `none` queries (`expect = []`).
 */

export const RECALL_K = 5;

export interface EvalCase {
  text: string;
  lang: "pt" | "en";
  expect: readonly string[];
  /** Ids `find` returned, best first. */
  got: readonly string[];
}

export interface EvalFailure {
  text: string;
  lang: "pt" | "en";
  expected: string[];
  /** The top 5 results. */
  got: string[];
  reason: "missed" | "not_silent";
}

export interface EvalMetrics {
  /** `null` when the golden set has no case the metric applies to. */
  recall5: number | null;
  mrr: number | null;
  silence: number | null;
  counts: { total: number; expected: number; none: number };
  failures: EvalFailure[];
}

/** 1-based rank of the first expected id, or `null`. */
function firstRank(testCase: EvalCase): number | null {
  const index = testCase.got.findIndex((id) => testCase.expect.includes(id));
  return index === -1 ? null : index + 1;
}

const mean = (values: readonly number[]): number | null => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);

export function computeMetrics(cases: readonly EvalCase[]): EvalMetrics {
  const withExpected = cases.filter((testCase) => testCase.expect.length > 0);
  const none = cases.filter((testCase) => testCase.expect.length === 0);
  const failures: EvalFailure[] = [];
  const hits: number[] = [];
  const reciprocal: number[] = [];

  for (const testCase of withExpected) {
    const rank = firstRank(testCase);
    hits.push(rank !== null && rank <= RECALL_K ? 1 : 0);
    reciprocal.push(rank === null ? 0 : 1 / rank);
    if (rank === null || rank > RECALL_K) {
      failures.push({ text: testCase.text, lang: testCase.lang, expected: [...testCase.expect], got: testCase.got.slice(0, RECALL_K), reason: "missed" });
    }
  }
  const silent: number[] = [];
  for (const testCase of none) {
    const quiet = testCase.got.length === 0;
    silent.push(quiet ? 1 : 0);
    if (!quiet) failures.push({ text: testCase.text, lang: testCase.lang, expected: [], got: testCase.got.slice(0, RECALL_K), reason: "not_silent" });
  }

  return {
    recall5: mean(hits),
    mrr: mean(reciprocal),
    silence: mean(silent),
    counts: { total: cases.length, expected: withExpected.length, none: none.length },
    failures,
  };
}
