import * as z from "zod/v4";
import { AVAILABLE_SOURCES, DEFAULT_CONFIG, loadConfig, OmtError } from "@oh-my-tools/core";
import { failure, ok, type ToolContext, type ToolResult } from "./tools-support.ts";

export function registerStatusTool(context: ToolContext): void {
  const { deps, preferences, feedback } = context;

  async function profile(): Promise<ToolResult> {
    const config = loadConfig(deps.catalog.paths.configFile) ?? structuredClone(DEFAULT_CONFIG);
    const status = await deps.catalog.status();
    return ok({
      sources: AVAILABLE_SOURCES.map((source) => ({ key: source.key, label: source.label, enabled: config.sources[source.key], origin: "config.toml (omt config, or manage_preferences)" })),
      toolkits: config.toolkits.map((name) => ({ name, origin: "config.toml (omt config)" })),
      counts: status.counts,
      lastSync: status.lastSync,
      preferences: preferences.list().map((preference) => ({
        ...preference,
        origin: `${preference.scope === "global" || preference.scope === "session" ? preference.scope : "project"} scope, by ${preference.created_by ?? preference.source}`,
      })),
      notes: feedback.listNotes().map((note) => ({ ...note, origin: "note you added (omt note or record_feedback)" })),
    });
  }

  context.server.registerTool(
    "catalog_status",
    {
      title: "Catalog status",
      description: "Use when the user asks about the catalog, a sync, or what oh-my-tools knows about them. action: status (last sync, pending, errors), sync (starts in the background, does not wait), profile.",
      inputSchema: z.object({ action: z.enum(["status", "sync", "profile"]) }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ action }): Promise<ToolResult> => {
      try {
        if (action === "status") return ok((await deps.catalog.status()) as unknown as Record<string, unknown>);
        if (action === "profile") return await profile();
        if (deps.sync === undefined) throw new OmtError("source_missing", "No source is configured to sync from.", { hint: "gh auth login" });
        const started = deps.sync.start("requested");
        return ok({ sync: started }, started === "started" ? "Sync started in the background; ask for the status to follow it." : "A sync is already running.");
      } catch (error) {
        return failure(error);
      }
    },
  );
}
