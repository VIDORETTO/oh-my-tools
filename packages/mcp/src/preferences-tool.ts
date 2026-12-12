import * as z from "zod/v4";
import {
  AVAILABLE_SOURCES,
  DEFAULT_CONFIG,
  isOmtError,
  loadConfig,
  OmtError,
  saveConfig,
  type NewPreference,
  type OmtConfig,
  type ScopeKind,
  type SourceKey,
} from "@oh-my-tools/core";
import { failure, ok, type RequestContextLike, type ToolContext, type ToolResult } from "./tools-support.ts";

const ORIGINS = ["toolkit", "owned", "starred", "external"] as const;
const SOURCE_KEYS = AVAILABLE_SOURCES.map((source) => source.key) as [SourceKey, ...SourceKey[]];

const Input = z.object({
  action: z.enum(["list", "add", "remove", "explain", "sources"]),
  id: z.string().optional().describe("remove/explain: preference id, e.g. p-001."),
  kind: z.enum(["boost", "rule", "block", "proactivity"]).optional().describe("add."),
  target: z
    .object({
      origin: z.array(z.enum(ORIGINS)).optional(),
      topic: z.array(z.string()).optional(),
      owner: z.array(z.string()).optional(),
      capability: z.array(z.string()).optional().describe("block/boost: capability ids."),
    })
    .optional()
    .describe("add: what it applies to."),
  effect: z.enum(["only", "exclude"]).optional().describe("rule."),
  weight: z.number().optional().describe("boost 0.5-1.5."),
  level: z.enum(["off", "on_request", "contextual", "proactive"]).optional().describe("proactivity."),
  scope: z.enum(["global", "project", "session"]).optional().describe("list filter, or add scope (default global; session is gone on restart)."),
  statement: z.string().optional().describe("The user's own words."),
  enable: z.array(z.enum(SOURCE_KEYS)).optional().describe("sources: turn on."),
  disable: z.array(z.enum(SOURCE_KEYS)).optional().describe("sources: turn off (hidden from find, data kept)."),
});
type Args = z.infer<typeof Input>;

function sourcesView(config: OmtConfig) {
  return AVAILABLE_SOURCES.map((source) => ({ key: source.key, label: source.label, enabled: config.sources[source.key] }));
}

export function registerPreferencesTool(context: ToolContext): void {
  const { deps, preferences } = context;
  const { configFile } = deps.catalog.paths;

  /** A block names a capability: check it against the catalog and store its canonical id (like `omt prefs add`). */
  async function canonical(ids: readonly string[]): Promise<string[]> {
    const out: string[] = [];
    for (const id of ids) {
      try {
        out.push((await deps.catalog.show(id)).id);
      } catch (error) {
        if (isOmtError(error) && error.code === "capability_not_found") {
          throw new OmtError("preference_invalid", `There is no capability "${id}" in the catalog. Check the id with find_capabilities.`, error.suggestions === undefined ? {} : { suggestions: error.suggestions });
        }
        if (isOmtError(error) && error.code === "catalog_missing") out.push(id);
        else throw error;
      }
    }
    return out;
  }

  async function add(args: Args, ctx: RequestContextLike): Promise<ToolResult> {
    if (args.kind === undefined) throw new OmtError("preference_invalid", "add needs a kind: boost, rule, block or proactivity.");
    const target: Record<string, string[]> = {};
    for (const key of ["origin", "topic", "owner", "capability"] as const) if (args.target?.[key] !== undefined && args.target[key]!.length > 0) target[key] = args.target[key]!;
    if (args.kind === "block" && target["capability"] !== undefined) target["capability"] = await canonical(target["capability"]);
    const input = {
      kind: args.kind,
      ...(Object.keys(target).length > 0 ? { target } : {}),
      ...(args.effect === undefined ? {} : { effect: args.effect }),
      ...(args.weight === undefined ? {} : { weight: args.weight }),
      ...(args.level === undefined ? {} : { level: args.level }),
      ...(args.scope === undefined ? {} : { scope: args.scope }),
      ...(args.statement === undefined ? {} : { statement: args.statement }),
      source: "agent",
      created_by: context.harness(ctx) ?? "mcp",
    };
    const added = preferences.add(input as unknown as NewPreference);
    return ok({ preference: added.preference, overlaps: added.overlaps });
  }

  function sources(args: Args, ctx: RequestContextLike): ToolResult {
    const config = loadConfig(configFile) ?? structuredClone(DEFAULT_CONFIG);
    const off = args.disable ?? [];
    const on = args.enable ?? [];
    if (off.length + on.length > 0) {
      for (const key of off) config.sources[key] = false;
      for (const key of on) config.sources[key] = true;
      saveConfig(configFile, config);
      context.audit("config.sources", `Sources changed: ${[...on.map((k) => `${k} on`), ...off.map((k) => `${k} off`)].join(", ")}`, { enable: on, disable: off, actor: context.harness(ctx) ?? "mcp" });
      deps.onConfigChanged?.();
    }
    return ok({ sources: sourcesView(config) });
  }

  context.server.registerTool(
    "manage_preferences",
    {
      title: "Manage preferences",
      description:
        "Use only when the user asks to boost, limit or block results, or to turn sources on or off. action: list, add, remove, explain, sources. Scopes: global, project, session.",
      inputSchema: Input,
      // `remove` deletes a preference, so the tool as a whole is marked destructive.
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async (args, ctx): Promise<ToolResult> => {
      try {
        switch (args.action) {
          case "list":
            return ok({ preferences: preferences.list(args.scope === undefined ? {} : { scope: args.scope as ScopeKind }) });
          case "add":
            return await add(args, ctx);
          case "remove": {
            if (args.id === undefined) throw new OmtError("preference_invalid", "remove needs the preference id.");
            return ok({ removed: preferences.remove(args.id, { actor: context.harness(ctx) ?? "mcp" }) });
          }
          case "explain":
            return ok({ explanations: preferences.explain(args.id) });
          case "sources":
            return sources(args, ctx);
        }
      } catch (error) {
        return failure(error);
      }
    },
  );
}
