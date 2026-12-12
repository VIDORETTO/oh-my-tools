import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { McpCommand } from "./types.ts";

/** Absolute path of the universal skill shipped with this package. */
export const skillAssetPath: string = fileURLToPath(new URL("../assets/skill/SKILL.md", import.meta.url));

export function loadSkill(): string {
  return readFileSync(skillAssetPath, "utf8");
}

/** Placeholder in the skill asset for the command that launches the omt CLI. */
export const CLI_PLACEHOLDER = "{{OMT_CLI}}";

function quote(path: string): string {
  return `"${path.replace(/\\/g, "/")}"`;
}

/** Fills the skill's CLI placeholder with the same absolute command the MCP config uses (omt is not on PATH in F2). */
export function renderSkill(template: string, mcp: McpCommand): string {
  const cli = [mcp.command, ...(mcp.args.at(-1) === "mcp" ? mcp.args.slice(0, -1) : mcp.args)].map(quote).join(" ");
  return template.split(CLI_PLACEHOLDER).join(cli);
}
