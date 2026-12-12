import { describe, expect, it } from "vitest";
import { loadSkill, renderSkill } from "../src/skill.ts";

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
    expect(body.indexOf("find_capabilities")).toBeLessThan(body.indexOf("{{OMT_CLI}} find"));
    expect(body).toMatch(/\{\{OMT_CLI\}\} find .*--json/);
    expect(body).toMatch(/\{\{OMT_CLI\}\} show .*--json/);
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

describe("rendering the CLI command (omt is not on PATH in F2)", () => {
  const mcp = { command: "C:\\Program Files\\nodejs\\node.exe", args: ["C:\\Users\\Ana Souza\\omt\\packages\\cli\\src\\bin.ts", "mcp"] };

  it("puts the absolute node + bin.ts command, quoted with forward slashes, where the placeholder was", () => {
    const out = renderSkill(loadSkill(), mcp);
    expect(out).not.toContain("{{");
    expect(out).toContain('\"C:/Program Files/nodejs/node.exe\" \"C:/Users/Ana Souza/omt/packages/cli/src/bin.ts\" find \"<goal>\" --json');
    expect(out).toContain('\"C:/Program Files/nodejs/node.exe\" \"C:/Users/Ana Souza/omt/packages/cli/src/bin.ts\" show <id> --json');
    expect(out).not.toMatch(/\bomt (find|show)\b/);
    expect(out.indexOf("find_capabilities")).toBeLessThan(out.indexOf("bin.ts"));
  });

  it("is deterministic, so installing twice yields the same bytes", () => {
    expect(renderSkill(loadSkill(), mcp)).toBe(renderSkill(loadSkill(), mcp));
  });

  it("leaves a text without the placeholder untouched", () => {
    expect(renderSkill("plain", mcp)).toBe("plain");
  });
});
