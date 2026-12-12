import { describe, expect, it } from "vitest";
import { estimateTokens, formatCompact, formatFindText, type FindItem, type FindResult } from "@oh-my-tools/core";

function item(n: number, overrides: Partial<FindItem> = {}): FindItem {
  return { id: `gh:ana/tool-${n}#`, name: `tool-${n}`, kind: "cli", origin: "owned", summary: `Does thing number ${n} with a fairly long description so tokens add up.`, score: 1.5, why: ["name: pdf"], flags: [], ...overrides };
}

describe("formatFindText", () => {
  it("prints the F1 text byte for byte (origin, flags, summary, why)", () => {
    const result: FindResult = {
      mode: "lexical",
      items: [
        item(1, { name: "pdf-extract", id: "gh:ana/toolkit#tools/pdf-extract", origin: "toolkit", summary: "Extrai texto e tabelas de PDF.", score: 2.093, why: ["name: pdf", "origin: toolkit (x1.4)"] }),
        item(2, { name: "bare", id: "gh:x/bare#", origin: "starred", summary: "", flags: ["suspicious"], score: 1, why: ["topics: pdf"] }),
      ],
    };
    expect(formatFindText(result)).toBe(
      "1. pdf-extract  [toolkit]  gh:ana/toolkit#tools/pdf-extract  (score 2.093)\n   Extrai texto e tabelas de PDF.\n   why: name: pdf; origin: toolkit (x1.4)\n" +
        "2. bare  [starred, suspicious]  gh:x/bare#  (score 1)\n   why: topics: pdf\n",
    );
  });

  it("says so when nothing was found", () => {
    expect(formatFindText({ mode: "lexical", items: [] })).toBe("Nothing relevant found.\n");
  });
});

describe("estimateTokens", () => {
  it("is zero for empty text and grows with length (about 4 characters a token)", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });
});

describe("formatCompact", () => {
  const five: FindResult = { mode: "lexical", items: [1, 2, 3, 4, 5].map((n) => item(n)) };

  it("keeps every result when the budget is large", () => {
    const text = formatCompact(five, { maxTokens: 10_000 });
    for (const n of [1, 2, 3, 4, 5]) expect(text).toContain(`tool-${n}`);
    expect(text.endsWith("\n")).toBe(true);
  });

  it("respects the token limit with 5 results, keeping the best ones first", () => {
    const full = estimateTokens(formatCompact(five, { maxTokens: 10_000 }));
    const limit = Math.floor(full / 2);
    const text = formatCompact(five, { maxTokens: limit });
    expect(estimateTokens(text)).toBeLessThanOrEqual(limit);
    expect(text).toContain("tool-1");
    expect(text).not.toContain("tool-5");
  });

  it("returns an empty string when not even one result fits", () => {
    expect(formatCompact(five, { maxTokens: 1 })).toBe("");
  });

  it("says so when there are no results", () => {
    expect(formatCompact({ mode: "lexical", items: [] }, { maxTokens: 100 })).toBe("Nothing relevant found.\n");
  });
});
