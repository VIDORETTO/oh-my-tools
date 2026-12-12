import { join } from "node:path";
import { parse } from "smol-toml";
import { createConfigAdapter, detectByCommandOrDir, type ConfigEditor } from "../config-adapter.ts";
import { findBlock, hasTomlTable, removeBlock, removeTomlTable, upsertBlock } from "../editors/toml-block.ts";
import type { HarnessContext } from "../types.ts";
import { agentsSkillPath } from "./pi.ts";

const BLOCK_ID = "omt";
const TABLE = "mcp_servers.omt";

/** `$CODEX_HOME`, else `~/.codex`; the same file is read by the Codex CLI, the IDE extension and the desktop app (R2 S1). */
export const codexHome = (ctx: HarnessContext): string => ctx.env?.CODEX_HOME ?? join(ctx.home, ".codex");

/** TOML string for a path or argument: a literal `'...'` string (no escapes, so Windows `\` is safe), basic string only if needed. */
export function tomlString(value: string): string {
  if (!/['\r\n]/.test(value)) return `'${value}'`;
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n")}"`;
}

/** The `[mcp_servers.omt]` table omt writes (LF endings; the block editor converts to the file's endings). */
export function codexTable(ctx: HarnessContext): string {
  const lines = [
    `[${TABLE}]`,
    `command = ${tomlString(ctx.mcp.command)}`,
    `args = [${ctx.mcp.args.map(tomlString).join(", ")}]`,
    "startup_timeout_sec = 30",
    "tool_timeout_sec = 60",
  ];
  // Codex starts MCP servers with a reduced environment on Windows; pass the few variables omt needs by name (never by value).
  if ((ctx.platform ?? process.platform) === "win32") lines.push(`env_vars = ["SystemRoot", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]`);
  return lines.join("\n");
}

function blockBody(text: string): string | undefined {
  const at = findBlock(text, BLOCK_ID);
  if (at === undefined) return undefined;
  const lines = text.slice(at.start, at.end).replace(/\r\n/g, "\n").split("\n").filter((l, i, all) => l !== "" || i < all.length - 1);
  return lines.slice(1, -1).join("\n");
}

const codexEditor: ConfigEditor = {
  keyPath: () => ["mcp_servers", "omt"],
  problem(text) {
    try {
      parse(text);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message.split("\n")[0] : "invalid TOML";
    }
  },
  current(text) {
    if (text === undefined) return undefined;
    const body = blockBody(text);
    if (body !== undefined) return body;
    return hasTomlTable(text, TABLE) ? (parse(text) as { mcp_servers?: Record<string, unknown> }).mcp_servers?.omt : undefined;
  },
  desired: codexTable,
  write(text, ctx, replace) {
    let next = text ?? "";
    if (replace && blockBody(next) === undefined) next = removeTomlTable(next, TABLE);
    return upsertBlock(next, BLOCK_ID, codexTable(ctx));
  },
  valueAt: (text) => codexEditor.current(text),
  strip: (text) => removeBlock(text, BLOCK_ID),
};

/**
 * Codex (CLI, IDE extension, ChatGPT desktop): a marked block with `[mcp_servers.omt]` in `~/.codex/config.toml`.
 * The file is edited as text so the user's comments and keys stay byte-identical; the result is parsed before it is written.
 * The `codex` binary is not used to write (on Windows it is an npm `.cmd` shim that cannot be spawned without a shell).
 */
export const codexAdapter = createConfigAdapter({
  id: "codex",
  label: "Codex",
  detect: (ctx) => detectByCommandOrDir(ctx, "Codex", "codex", codexHome(ctx)),
  configPath: (ctx) => join(codexHome(ctx), "config.toml"),
  skillPath: agentsSkillPath,
  extraRoots: (ctx) => [codexHome(ctx)],
  editor: codexEditor,
});
