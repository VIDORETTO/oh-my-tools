import { join } from "node:path";
import { createConfigAdapter, detectByCommandOrDir } from "../config-adapter.ts";
import { jsonEntryEditor } from "../editors/json-entry.ts";
import type { HarnessContext } from "../types.ts";
import { agentsSkillPath } from "./pi.ts";

/** `opencode debug paths` reports config = `~/.config/opencode` on Windows too (XDG-style); `XDG_CONFIG_HOME` wins when set. */
export const opencodeConfigDir = (ctx: HarnessContext): string => join(ctx.env?.XDG_CONFIG_HOME ?? join(ctx.home, ".config"), "opencode");

/** `opencode.jsonc` when it exists, else `opencode.json` (the real file may hold comments either way). */
export function opencodeConfigPath(ctx: HarnessContext): string {
  const dir = opencodeConfigDir(ctx);
  const jsonc = join(dir, "opencode.jsonc");
  return ctx.fs.exists(jsonc) ? jsonc : join(dir, "opencode.json");
}

/**
 * OpenCode V2: `mcp.servers.omt = { type: "local", command: [..], timeout: { startup } }`.
 * The V1 shape `mcp.omt` (flat, still loaded by 2.x) is recognised so an existing entry is never duplicated.
 */
export const opencodeAdapter = createConfigAdapter({
  id: "opencode",
  label: "OpenCode",
  detect: (ctx) => detectByCommandOrDir(ctx, "OpenCode", "opencode", opencodeConfigDir(ctx)),
  configPath: opencodeConfigPath,
  skillPath: agentsSkillPath,
  extraRoots: (ctx) => [opencodeConfigDir(ctx)],
  note: (ctx) => (ctx.fs.exists(join(opencodeConfigDir(ctx), "opencode.jsonc")) && ctx.fs.exists(join(opencodeConfigDir(ctx), "opencode.json")) ? "Both opencode.json and opencode.jsonc exist; omt edits the .jsonc one." : undefined),
  editor: jsonEntryEditor({
    path: () => ["mcp", "servers", "omt"],
    legacyPaths: [["mcp", "omt"]],
    desired: (ctx) => ({ type: "local", command: [ctx.mcp.command, ...ctx.mcp.args], timeout: { startup: 30000 } }),
  }),
});
