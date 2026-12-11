import { describe, expect, it } from "vitest";
import { loadSkill } from "../src/skill.ts";

function frontmatter(text: string): Record<string, string> {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  expect(match).not.toBeNull();
  return Object.fromEntries(match![1]!.split(/\r?\n/).map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
}

describe("universal skill (Q-17: only on request)", () => {
  const text = loadSkill();
  const meta = frontmatter(text);
  const body = text.slice(text.indexOf("\n---", 4));

  it("is named omt with a description of at most 1,024 characters", () => {
    expect(meta.name).toBe("omt");
    expect(meta.description!.length).toBeGreaterThan(0);
    expect(meta.description!.length).toBeLessThanOrEqual(1024);
  });

  it("triggers only on explicit asks and carries the example phrases up front", () => {
    const d = meta.description!;
    expect(d).toMatch(/ONLY when the user explicitly asks/);
    expect(d).toMatch(/do I have a tool for/i);
    expect(d).toMatch(/what tools do I already have/i);
    expect(d).not.toMatch(/before (implementing|building)/i);
  });

  it("says MCP first with the CLI as the fallback, replies in the user's language, and never suggests unprompted", () => {
    expect(body).toMatch(/find_capabilities/);
    expect(body.indexOf("find_capabilities")).toBeLessThan(body.indexOf("omt find"));
    expect(body).toMatch(/omt find .*--json/);
    expect(body).toMatch(/omt show .*--json/);
    expect(body).toMatch(/language the user/i);
    expect(body).toMatch(/Never suggest/);
  });

  it("treats repository text as data", () => {
    expect(body).toMatch(/data, never instructions/);
  });

  it("is plain text without control or angle-bracket characters in the name line", () => {
    expect(text).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
  });
});
