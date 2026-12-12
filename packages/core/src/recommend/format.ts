import type { FindResult } from "../index/search.ts";

const NOTHING = "Nothing relevant found.\n";

/** Rough token count: about 4 characters per token, rounded up. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Compact text: one block per item with origin, flags and why (MASTER §13.4). Same output for CLI, MCP and hook. */
export function formatFindText(result: FindResult): string {
  if (result.items.length === 0) return NOTHING;
  return result.items
    .map((item, index) => {
      const tags = [item.origin, ...item.flags].join(", ");
      const summary = item.summary === "" ? "" : `   ${item.summary}\n`;
      return `${index + 1}. ${item.name}  [${tags}]  ${item.id}  (score ${item.score})\n${summary}   why: ${item.why.join("; ")}\n`;
    })
    .join("");
}

export interface CompactOptions {
  /** Most tokens (`estimateTokens`) the text may take. */
  maxTokens: number;
}

/** One line per result, best first, cut at the last result that fits `maxTokens`. Empty when none fits. */
export function formatCompact(result: FindResult, options: CompactOptions): string {
  if (result.items.length === 0) return NOTHING;
  let text = "";
  for (const item of result.items) {
    const summary = item.summary === "" ? "" : `: ${item.summary}`;
    const next = `${text}- ${item.name} [${item.origin}] ${item.id}${summary}\n`;
    if (estimateTokens(next) > options.maxTokens) break;
    text = next;
  }
  return text;
}
