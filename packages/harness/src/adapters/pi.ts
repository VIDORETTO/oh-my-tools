import { join } from "node:path";
import { createConfigAdapter, detectByCommandOrDir } from "../config-adapter.ts";
import { jsonEntryEditor } from "../editors/json-entry.ts";
import type { HarnessContext } from "../types.ts";

/** The user-level skill location that Pi, oh-my-pi, OpenCode and Codex all read (Agent Skills convention). */
export const agentsSkillPath = (ctx: HarnessContext): string => join(ctx.home, ".agents", "skills", "omt", "SKILL.md");

/** Pi's user directory: `PI_CODING_AGENT_DIR` when set, else `~/.pi/agent` (Pi docs, environment-variables.md). */
export const piAgentDir = (ctx: HarnessContext): string => ctx.env?.PI_CODING_AGENT_DIR ?? join(ctx.home, ".pi", "agent");

/** Pi: native MCP client reading `<agent dir>/mcp.json` (`mcpServers`, stdio = command/args/env/cwd). Pi docs: mcp.md. */
export const piAdapter = createConfigAdapter({
  id: "pi",
  label: "Pi",
  detect: (ctx) => detectByCommandOrDir(ctx, "Pi", "pi", join(ctx.home, ".pi")),
  configPath: (ctx) => join(piAgentDir(ctx), "mcp.json"),
  skillPath: agentsSkillPath,
  extraRoots: (ctx) => [piAgentDir(ctx)],
  editor: jsonEntryEditor({
    path: () => ["mcpServers", "omt"],
    desired: (ctx) => ({ command: ctx.mcp.command, args: [...ctx.mcp.args] }),
  }),
});
