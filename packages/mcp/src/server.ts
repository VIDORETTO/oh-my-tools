import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import {
  appendAudit,
  createFeedback,
  createPreferenceStore,
  estimateTokens,
  FindResultSchema,
  formatCompact,
  formatFindText,
  SHOW_LEVELS,
  type Catalog,
  type Feedback,
  type PreferenceStore,
  type Project,
  type ShowLevel,
} from "@oh-my-tools/core";
import pkg from "../package.json" with { type: "json" };
import type { BackgroundSync } from "./background-sync.ts";
import { resolveHarness } from "./harness-id.ts";
import { registerFeedbackTool } from "./feedback-tool.ts";
import { registerPreferencesTool } from "./preferences-tool.ts";
import { registerStatusTool } from "./status-tool.ts";
import { failure, ok, type RequestContextLike, type ToolContext, type ToolResult } from "./tools-support.ts";

/** What the server needs from the world. */
export interface OmtServerDeps {
  catalog: Catalog;
  /**
   * The ONE preference store of the process, created with `session: true`. The same instance must be given to
   * `createCatalog({ preferences })`, so a session preference changes what `find_capabilities` returns.
   * Absent: a private one (tests that never touch preferences).
   */
  preferences?: PreferenceStore;
  /** Notes and `suggested`/`accepted`/`rejected` events. Absent: over `catalog.paths.dataDir`. */
  feedback?: Feedback;
  /** The working project at server start (`resolveProject(cwd)`); recorded in events and applied by `find`. */
  project?: Project | null;
  /** Starts a sync without waiting; `catalog_status` action `sync`. Absent: that action says no source is configured. */
  sync?: BackgroundSync;
  /** Called after `manage_preferences` changed `config.toml`, so the host can rebuild what read it at creation (the hidden sources). */
  onConfigChanged?: () => void;
  version?: string;
}

/** Text budget of one `find_capabilities` answer (NFR-05). */
export const FIND_TEXT_MAX_TOKENS = 600;
const DEFAULT_LIMIT = 5;

/** On demand by default (Q-17): the user's request is the trigger; nothing proactive without opt-in. */
export const INSTRUCTIONS = [
  "oh-my-tools finds the skills, agents, MCP servers and tools the user already has.",
  "Call find_capabilities when the user asks which tool to use, or says what they want to accomplish and wants an existing capability for it. Call get_capability to see how to install or run a result.",
  "Use manage_preferences, record_feedback and catalog_status only when the user asks to change preferences or sources, give feedback on a result, or see the catalog state.",
  "Do not search or suggest capabilities unless the user asks. Report results with origin and why; the user decides.",
].join("\n");

export function createOmtServer(deps: OmtServerDeps): McpServer {
  const server = new McpServer({ name: "oh-my-tools", version: deps.version ?? pkg.version }, { instructions: INSTRUCTIONS });
  const dataDir = deps.catalog.paths.dataDir;
  const project = deps.project ?? null;
  const preferences = deps.preferences ?? createPreferenceStore({ dataDir, project, session: true });
  const feedback = deps.feedback ?? createFeedback({ dataDir });
  /** The client's stable id (e.g. `claude-code`) from the request envelope (2026 era), the handshake (2025 era) or `OMT_HARNESS`. */
  const harness = (ctx?: RequestContextLike): string | undefined => resolveHarness(ctx, () => server.server.getClientVersion());
  const stderr = (message: string) => process.stderr.write(`omt mcp: ${message}\n`);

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
      // Read-only for the user: the `suggested` event is bookkeeping in omt's own data, so harnesses must not ask approval for every search.
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ goal, limit }, ctx): Promise<ToolResult> => {
      try {
        const caller = harness(ctx);
        const result = await deps.catalog.find({ goal, limit: limit ?? DEFAULT_LIMIT }, deps.project === undefined ? {} : { project: deps.project });
        // Each item shown is a `suggested` event (FR-011). A failure here never costs the user the answer.
        for (const item of result.items) {
          try {
            feedback.recordEvent({ type: "suggested", capabilityId: item.id, ...(project === null ? {} : { project: project.id }), ...(caller === undefined ? {} : { harness: caller }) });
          } catch (error) {
            stderr(`could not record the suggestion of ${item.id}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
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
        return ok(shown as unknown as Record<string, unknown>);
      } catch (error) {
        return failure(error);
      }
    },
  );

  const context = { server, deps, preferences, feedback, project, harness, audit: (action: string, summary: string, details?: Record<string, unknown>) => appendAudit(dataDir, { action, summary, ...(details === undefined ? {} : { details }) }) };
  registerPreferencesTool(context);
  registerFeedbackTool(context);
  registerStatusTool(context);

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
  server.registerResource("preferences", "omt://preferences", { title: "Preferences", description: "The preferences in effect: global, this project and this session.", mimeType: "application/json" }, (uri) => ({
    contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify({ preferences: preferences.list() }, null, 2) }],
  }));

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
