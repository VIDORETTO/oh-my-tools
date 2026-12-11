/**
 * Reciprocal Rank Fusion of the lexical and vector rankings (plan, item 8; ADR-015):
 * each list gives an item 1 / (k + rank); the sums are the fused score. Only ranks
 * count, so bm25 and cosine never need a common scale.
 */
export const RRF_K = 60;

/** Lists of ids, best first → id → fused score. An id may be in any subset of the lists. */
export function rrf(lists: readonly (readonly string[])[], k: number = RRF_K): Map<string, number> {
  const scores = new Map<string, number>();
  for (const list of lists) {
    list.forEach((id, index) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1)));
  }
  return scores;
}
