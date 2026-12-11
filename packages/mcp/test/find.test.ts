import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { estimateTokens, FindResultSchema } from "@oh-my-tools/core";
import { openSession, type Session } from "./harness.ts";

let session: Session;
beforeEach(async () => {
  session = await openSession();
});
afterEach(async () => {
  await session.close();
});

function textOf(result: { content?: unknown }): string {
  const blocks = result.content as { type: string; text?: string }[];
  return blocks.map((block) => block.text ?? "").join("");
}

describe("find_capabilities", () => {
  it("AC-001: PDF invoices goal returns pdf-extract and docling in the top 5, valid structure, text within 600 tokens", async () => {
    const result = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    expect(result.isError).not.toBe(true);
    const found = FindResultSchema.parse(result.structuredContent);
    const top5 = found.items.slice(0, 5).map((item) => item.name);
    expect(top5).toContain("pdf-extract");
    expect(top5).toContain("docling");
    expect(estimateTokens(textOf(result))).toBeLessThanOrEqual(600);
  });

  it("AC-002: an unrelated goal gives an empty list and a short sentence", async () => {
    const result = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "receita de bolo de cenoura" } });
    expect(result.isError).not.toBe(true);
    expect(FindResultSchema.parse(result.structuredContent).items).toEqual([]);
    expect(textOf(result)).toBe("Nothing relevant found.\n");
  });
});
