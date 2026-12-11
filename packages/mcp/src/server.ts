import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { estimateTokens, FindResultSchema, formatCompact, formatFindText, isOmtError, SHOW_LEVELS } from "@oh-my-tools/core";
import type { Catalog, ShowLevel } from "@oh-my-tools/core";
import pkg from "../package.json" with { type: "json" };

/** What the server needs from the world. TK-006 adds more members (preferences, feedback, data dir). */
export interface OmtServerDeps {
  catalog: Pick<Catalog, "find" | "show">;
  version?: string;
}

/** Text budget of one `find_capabilities` answer (NFR-05). */
export const FIND_TEXT_MAX_TOKENS = 600;
const DEFAULT_LIMIT = 5;

/** On demand by default (Q-17): the user's request is the trigger; nothing proactive without opt-in. */
export const INSTRUCTIONS = [
  "oh-my-tools finds the skills, agents, MCP servers and tools the user already has.",
  "Call find_capabilities when the user asks which tool to use, or says what they want to accomplish and wants an existing capability for it. Call get_capability to see how to install or run a result.",
  "Do not search or suggest capabilities unless the user asks. Report results with origin and why; the user decides.",
].join("\n");

type ToolResult = { content: { type: "text"; text: string }[]; structuredContent?: Record<string, unknown>; isError?: true };

function failure(error: unknown): ToolResult {
  if (!isOmtError(error)) throw error;
  const detail = { code: error.code, message: error.message, ...(error.hint ? { hint: error.hint } : {}), ...(error.suggestions ? { suggestions: error.suggestions } : {}) };
  return { isError: true, content: [{ type: "text", text: `${error.code}: ${error.message}` }], structuredContent: { error: detail } };
}

export function createOmtServer(deps: OmtServerDeps): McpServer {
  const server = new McpServer({ name: "oh-my-tools", version: deps.version ?? pkg.version },
    { instructions: INSTRUCTIONS });

  server.registerTool(
    "find_capabilities",
    {
      title: "Find capabilities",
      description:
        "Find skills, agents, MCP servers and tools the user already has, by goal. Use when the user asks which tool to use or states what they want to accomplish. Returns ranked items with origin, flags and why.",
      inputSchema: z.object({
        goal: z.string().min(1).describe("What the user wants to do, in plain words."),
        limit: z.number().int().min(1).max(50).optional().describe(`Most results (default ${DEFAULT_LIMIT}).`),
      }),
      outputSchema: FindResultSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ goal, limit }): Promise<ToolResult> => {
      try {
        const result = await deps.catalog.find({ goal, limit: limit ?? DEFAULT_LIMIT });
        const full = formatFindText(result);
        const text = estimateTokens(full) <= FIND_TEXT_MAX_TOKENS ? full : formatCompact(result, { maxTokens: FIND_TEXT_MAX_TOKENS });
        return { content: [{ type: "text", text }], structuredContent: result };
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "get_capability",
    {
      title: "Get capability",
      description: "Show one capability by id: summary, install and run commands (usage) or the whole card (full). Use after find_capabilities, or when the user names an id.",
      inputSchema: z.object({
        id: z.string().min(1).describe("Capability id from find_capabilities, e.g. gh:owner/repo#path."),
        level: z.enum(SHOW_LEVELS as [ShowLevel, ...ShowLevel[]]).optional().describe("summary (default), usage (install and run commands) or full."),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id, level }): Promise<ToolResult> => {
      try {
        const shown = await deps.catalog.show(id, { level: level ?? "summary" });
        return { content: [{ type: "text", text: JSON.stringify(shown, null, 2) }], structuredContent: shown as unknown as Record<string, unknown> };
      } catch (error) {
        return failure(error);
      }
    },
  );

  const uriId = (variable: string | string[] | undefined): string => decodeURIComponent(Array.isArray(variable) ? (variable[0] ?? "") : (variable ?? ""));
  server.registerResource(
    "capability",
    new ResourceTemplate("omt://capability/{id}", { list: undefined }),
    { title: "Capability card", description: "The whole card of one capability. The id must be URL-encoded.", mimeType: "application/json" },
    async (uri, variables) => {
      const shown = await deps.catalog.show(uriId(variables.id), { level: "full" });
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(shown, null, 2) }] };
    },
  );

  server.registerPrompt(
    "omt-find",
    { title: "Find a capability", description: "Find what the user already has for a goal.", argsSchema: z.object({ goal: z.string().describe("What you want to do.") }) },
    ({ goal }) => ({ messages: [{ role: "user", content: { type: "text", text: `Use the find_capabilities tool for this goal and show me the options with their origin and why: ${goal}` } }] }),
  );
  server.registerPrompt("omt-prefs", { title: "My preferences", description: "Review and change oh-my-tools preferences." }, () => ({
    messages: [{ role: "user", content: { type: "text", text: "Show my oh-my-tools preferences (manage_preferences, action list) and help me change them in plain words." } }],
  }));

  return server;
}
