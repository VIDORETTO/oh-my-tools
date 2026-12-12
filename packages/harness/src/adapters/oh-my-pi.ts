import { join } from "node:path";
import { createConfigAdapter, detectByCommandOrDir } from "../config-adapter.ts";
import { jsonEntryEditor } from "../editors/json-entry.ts";
import { agentsSkillPath } from "./pi.ts";

/**
 * oh-my-pi (`omp`): user MCP file `~/.omp/agent/mcp.json` (`mcpServers`, same shape as Pi).
 * Its discovery code (`discovery/agents.ts`, v18.3.0) loads skills from `~/.agents/skills`, so the shared skill is enough.
 */
export const ohMyPiAdapter = createConfigAdapter({
  id: "oh-my-pi",
  label: "oh-my-pi",
  detect: (ctx) => detectByCommandOrDir(ctx, "oh-my-pi", "omp", join(ctx.home, ".omp")),
  configPath: (ctx) => join(ctx.home, ".omp", "agent", "mcp.json"),
  skillPath: agentsSkillPath,
  editor: jsonEntryEditor({
    path: () => ["mcpServers", "omt"],
    desired: (ctx) => ({ command: ctx.mcp.command, args: [...ctx.mcp.args] }),
  }),
});
