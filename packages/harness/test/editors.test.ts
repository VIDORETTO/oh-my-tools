import { describe, expect, it } from "vitest";
import { getJsonValue, parseJsonc, removeJsonValue, setJsonValue } from "../src/editors/json.ts";
import { findBlock, hasTomlTable, removeBlock, upsertBlock } from "../src/editors/toml-block.ts";

describe("JSON/JSONC editor", () => {
  it("sets a nested key and keeps every other byte of the file (comments, trailing commas, user servers)", () => {
    const text = `{\n  // my servers\n  "mcpServers": {\n    "mine": { "command": "x" } // keep\n  },\n  "theme": "dark",\n}\n`;
    const out = setJsonValue(text, ["mcpServers", "omt"], { command: "node", args: ["a", "mcp"] });
    expect(out).toContain("// my servers");
    expect(out).toContain(`"mine": { "command": "x" }`);
    expect(out).toContain("// keep");
    expect(out).toContain(`"theme": "dark"`);
    expect(getJsonValue(out, ["mcpServers", "omt"])).toEqual({ command: "node", args: ["a", "mcp"] });
    expect(getJsonValue(out, ["mcpServers", "mine"])).toEqual({ command: "x" });
  });

  it("creates the file content from nothing, with 2-space indent", () => {
    const out = setJsonValue("", ["mcpServers", "omt"], { command: "n" });
    expect(JSON.parse(out)).toEqual({ mcpServers: { omt: { command: "n" } } });
    expect(out).toContain('\n  "mcpServers"');
  });

  it("uses CRLF when the file uses CRLF, and keeps the file's indent", () => {
    const text = `{\r\n    "a": 1\r\n}\r\n`;
    const out = setJsonValue(text, ["b"], 2);
    expect(out).toBe(`{\r\n    "a": 1,\r\n    "b": 2\r\n}\r\n`);
  });

  it("removes only the given key", () => {
    const text = `{\n  // c\n  "a": 1,\n  "b": 2\n}\n`;
    expect(removeJsonValue(text, ["b"])).toBe(`{\n  // c\n  "a": 1\n}\n`);
    expect(removeJsonValue(text, ["zzz"])).toBe(text);
  });

  it("reports syntax errors instead of throwing, and tolerates comments and trailing commas", () => {
    expect(parseJsonc(`{ "a": [1,], // c\n}`).errors).toEqual([]);
    expect(parseJsonc(`{ "a": `).errors.length).toBeGreaterThan(0);
    expect(parseJsonc(`{ "a": 1 }`).value).toEqual({ a: 1 });
  });
});

describe("TOML marked block editor", () => {
  const user = `# my codex\nmodel = "x"\n\n[mcp_servers.other]\ncommand = "o"\n`;

  it("appends a delimited block, keeping the user's text untouched", () => {
    const out = upsertBlock(user, "omt", `[mcp_servers.omt]\ncommand = "node"`);
    expect(out.startsWith(user)).toBe(true);
    expect(out).toContain("# >>> oh-my-tools:omt (managed; do not edit) >>>");
    expect(out).toContain("# <<< oh-my-tools:omt <<<");
    expect(findBlock(out, "omt")).toBeDefined();
  });

  it("replaces the block in place (idempotent) and removing it returns the original bytes", () => {
    const once = upsertBlock(user, "omt", `[mcp_servers.omt]\ncommand = "a"`);
    const twice = upsertBlock(once, "omt", `[mcp_servers.omt]\ncommand = "a"`);
    expect(twice).toBe(once);
    const changed = upsertBlock(once, "omt", `[mcp_servers.omt]\ncommand = "b"`);
    expect(changed).toContain(`command = "b"`);
    expect(changed).not.toContain(`command = "a"`);
    expect(removeBlock(changed, "omt")).toBe(user);
    expect(removeBlock(user, "omt")).toBe(user);
  });

  it("works on an empty file and on CRLF files", () => {
    const empty = upsertBlock("", "omt", "[x]");
    expect(removeBlock(empty, "omt")).toBe("");
    const crlf = upsertBlock(`a = 1\r\n`, "omt", "[x]");
    expect(crlf).not.toMatch(/[^\r]\n/);
    expect(removeBlock(crlf, "omt")).toBe(`a = 1\r\n`);
  });

  it("detects a table of the same name outside the block", () => {
    expect(hasTomlTable(user, "mcp_servers.other")).toBe(true);
    expect(hasTomlTable(user, "mcp_servers.omt")).toBe(false);
    expect(hasTomlTable(`  [ mcp_servers.omt ]\n`, "mcp_servers.omt")).toBe(true);
    const out = upsertBlock(user, "omt", `[mcp_servers.omt]\nx=1`);
    expect(hasTomlTable(removeBlock(out, "omt"), "mcp_servers.omt")).toBe(false);
  });
});

import { appendJsonItem, removeJsonItem } from "../src/editors/json.ts";

describe("JSON array items (settings.json hooks)", () => {
  const text = `{\n  // my settings\n  "theme": "dark",\n  "hooks": {\n    "UserPromptSubmit": [\n      // mine\n      { "hooks": [{ "type": "command", "command": "mine" }] }\n    ]\n  }\n}\n`;

  it("appends to an existing array keeping the user's items and comments", () => {
    const out = appendJsonItem(text, ["hooks", "UserPromptSubmit"], { hooks: [{ type: "command", command: "omt" }] });
    expect(out).toContain("// my settings");
    expect(out).toContain("// mine");
    const list = getJsonValue(out, ["hooks", "UserPromptSubmit"]) as { hooks: { command: string }[] }[];
    expect(list.map((g) => g.hooks[0]!.command)).toEqual(["mine", "omt"]);
  });

  it("creates the array (and its parents) when missing", () => {
    const out = appendJsonItem(`{ "theme": "dark" }\n`, ["hooks", "UserPromptSubmit"], { a: 1 });
    expect(getJsonValue(out, ["hooks", "UserPromptSubmit"])).toEqual([{ a: 1 }]);
    expect(getJsonValue(out, ["theme"])).toBe("dark");
    expect(JSON.parse(appendJsonItem("", ["hooks", "X"], 1))).toEqual({ hooks: { X: [1] } });
  });

  it("removes one element by index and nothing else", () => {
    const added = appendJsonItem(text, ["hooks", "UserPromptSubmit"], { hooks: [{ command: "omt" }] });
    const back = removeJsonItem(added, ["hooks", "UserPromptSubmit"], 1);
    expect(getJsonValue(back, ["hooks", "UserPromptSubmit"])).toEqual([{ hooks: [{ type: "command", command: "mine" }] }]);
    expect(back).toContain("// mine");
    expect(back).toContain("// my settings");
  });
});
