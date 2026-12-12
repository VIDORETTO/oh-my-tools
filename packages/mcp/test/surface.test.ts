import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { estimateTokens } from "@oh-my-tools/core";
import { openSession, type Session } from "./harness.ts";

let session: Session;
beforeEach(async () => {
  session = await openSession();
});
afterEach(async () => {
  await session.close();
});

/** All 5 tools (OT-002); their definitions stay within 1.500 tokens (NFR-06). */
export const EXPECTED_TOOLS = ["find_capabilities", "get_capability", "manage_preferences", "record_feedback", "catalog_status"];
export const TOOL_BUDGET_TOKENS = 1500;

describe("server surface", () => {
  it("lists the ticket tools and keeps their definitions within the budget", async () => {
    const { tools } = await session.client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([...EXPECTED_TOOLS].sort());
    expect(estimateTokens(JSON.stringify(tools))).toBeLessThanOrEqual(TOOL_BUDGET_TOKENS);
  });

  it("annotations tell harnesses which tools need approval: reads are read-only, writes are not", async () => {
    const { tools } = await session.client.listTools();
    const readOnly = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint]));
    expect(readOnly).toEqual({ find_capabilities: true, get_capability: true, manage_preferences: false, record_feedback: false, catalog_status: false });
  });

  it("AC-004: instructions treat the user's request as the trigger and do not invite unprompted suggestions", async () => {
    const instructions = session.client.getInstructions() ?? "";
    expect(instructions).toMatch(/find_capabilities/);
    expect(instructions).toMatch(/when the user asks/i);
    expect(instructions).toMatch(/do not (search|suggest)[^.]*unless the user asks/i);
    expect(instructions).not.toMatch(/proactive(ly)?\s+(suggest|search|recommend)/i);
  });

  it("AC-005: lists prompts omt-find (goal) and omt-prefs", async () => {
    const { prompts } = await session.client.listPrompts();
    expect(prompts.map((prompt) => prompt.name).sort()).toEqual(["omt-find", "omt-prefs"]);
    const find = prompts.find((prompt) => prompt.name === "omt-find")!;
    expect(find.arguments?.map((argument) => argument.name)).toEqual(["goal"]);
    const got = await session.client.getPrompt({ name: "omt-find", arguments: { goal: "convert PDF to markdown" } });
    const text = JSON.stringify(got.messages);
    expect(text).toContain("convert PDF to markdown");
    expect(text).toContain("find_capabilities");
    const prefs = await session.client.getPrompt({ name: "omt-prefs" });
    expect(prefs.messages.length).toBeGreaterThan(0);
  });

  it("AC-005: resource omt://capability/{id} returns the card", async () => {
    const found = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    const id = (found.structuredContent as { items: { id: string }[] }).items[0]!.id;
    const read = await session.client.readResource({ uri: `omt://capability/${encodeURIComponent(id)}` });
    const content = read.contents[0] as { text: string; mimeType?: string };
    const card = JSON.parse(content.text) as { id: string; level: string };
    expect(card.id).toBe(id);
    expect(card.level).toBe("full");
    const { resourceTemplates } = await session.client.listResourceTemplates();
    expect(resourceTemplates.map((template) => template.uriTemplate)).toContain("omt://capability/{id}");
  });

  it("resource for an unknown id is an error, and the server stays alive", async () => {
    await expect(session.client.readResource({ uri: "omt://capability/nope" })).rejects.toThrow();
    const { tools } = await session.client.listTools();
    expect(tools.length).toBe(EXPECTED_TOOLS.length);
  });
});
