import {
  createPreferenceStore,
  describePreference,
  isOmtError,
  OmtError,
  resolveProject,
  type NewPreference,
  type PreferenceExplanation,
  type PreferenceStore,
  type ScopeKind,
} from "@oh-my-tools/core";
import type { CliCommand, CommandContext } from "./registry.ts";

/** `omt prefs list|add|rm|explain` (FR-009): the same results as the MCP `manage_preferences` tool, both on `PreferenceStore`. */

interface AddOptions {
  json?: boolean;
  effect?: string;
  origin: string[];
  topic: string[];
  owner: string[];
  capability: string[];
  weight?: string;
  level?: string;
  scope?: string;
  statement?: string;
}

const collect = (value: string, previous: string[]) => [...previous, ...value.split(",").map((part) => part.trim()).filter((part) => part !== "")];

function openStore(context: CommandContext): PreferenceStore {
  const project = resolveProject(context.deps.cwd ?? process.cwd());
  return createPreferenceStore({ dataDir: context.catalog().paths.dataDir, project });
}

function print(context: CommandContext, json: boolean, value: unknown, text: string): void {
  context.io.stdout.write(json ? `${JSON.stringify(value, null, 2)}\n` : text);
}

function explanationLines(entries: readonly PreferenceExplanation[]): string {
  if (entries.length === 0) return "No preferences.\n";
  return entries.map((entry) => `${describePreference(entry.preference)}\n   ${entry.status}: ${entry.reason}\n`).join("");
}

/** A `block` names a capability: check it against the catalog and store its canonical id (aliases resolve). Without a catalog there is nothing to check. */
async function canonicalCapabilities(context: CommandContext, ids: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (const id of ids) {
    try {
      out.push((await context.catalog().show(id)).id);
    } catch (error) {
      if (isOmtError(error) && error.code === "capability_not_found") {
        throw new OmtError("preference_invalid", `There is no capability "${id}" in the catalog. Check the id with \`omt find\`.`, error.suggestions === undefined ? {} : { suggestions: error.suggestions });
      }
      if (isOmtError(error) && error.code === "catalog_missing") out.push(id);
      else throw error;
    }
  }
  return out;
}

function guarded(context: CommandContext, json: boolean, action: () => Promise<void> | void): () => Promise<void> {
  return async () => {
    try {
      await action();
    } catch (error) {
      context.fail(error, { json });
    }
  };
}

export const prefsCommand: CliCommand = {
  register(program, context) {
    const prefs = program.command("prefs").description("Boost, limit or block what `omt find` returns (global or per project)");

    prefs
      .command("list")
      .description("List the preferences in effect")
      .option("--scope <scope>", "only global, project or session")
      .option("--json", "print JSON")
      .action(async (options: { scope?: string; json?: boolean }) => {
        const json = options.json === true;
        await guarded(context, json, () => {
          if (options.scope !== undefined && !["global", "project", "session"].includes(options.scope)) {
            context.usageError("--scope must be global, project or session");
            return;
          }
          const list = openStore(context).list(options.scope === undefined ? {} : { scope: options.scope as ScopeKind });
          print(context, json, list, list.length === 0 ? "No preferences.\n" : `${list.map(describePreference).join("\n")}\n`);
        })();
      });

    prefs
      .command("add")
      .description("Add a preference: boost, rule, block or proactivity")
      .argument("<kind>", "boost, rule, block or proactivity")
      .option("--effect <effect>", "rule: only or exclude")
      .option("--origin <origin>", "toolkit, owned, starred or external (repeat or comma-separate)", collect, [])
      .option("--topic <topic>", "a repository topic", collect, [])
      .option("--owner <owner>", "a repository owner", collect, [])
      .option("--capability <id>", "a capability id (block, boost)", collect, [])
      .option("--weight <n>", "boost factor, 0.5 to 1.5 (default 1.3)")
      .option("--level <level>", "proactivity: off, on_request, contextual or proactive")
      .option("--scope <scope>", "global (default), project (this repository)")
      .option("--statement <text>", "the preference in your own words")
      .option("--json", "print JSON")
      .action(async (kind: string, options: AddOptions) => {
        const json = options.json === true;
        await guarded(context, json, async () => {
          const target: Record<string, string[]> = {};
          for (const key of ["origin", "topic", "owner", "capability"] as const) if (options[key].length > 0) target[key] = options[key];
          if (kind === "block" && target["capability"] !== undefined) target["capability"] = await canonicalCapabilities(context, target["capability"]);
          const input = {
            kind,
            ...(Object.keys(target).length > 0 ? { target } : {}),
            ...(options.effect === undefined ? {} : { effect: options.effect }),
            ...(options.weight === undefined ? {} : { weight: Number(options.weight) }),
            ...(options.level === undefined ? {} : { level: options.level }),
            ...(options.scope === undefined ? {} : { scope: options.scope }),
            ...(options.statement === undefined ? {} : { statement: options.statement }),
            created_by: "omt-cli",
          };
          const added = openStore(context).add(input as unknown as NewPreference);
          const overlaps = added.overlaps.length === 0 ? "" : `Same target in another scope: ${added.overlaps.map((p) => p.id).join(", ")}. \`omt prefs explain\` shows which wins.\n`;
          print(context, json, added, `Added ${describePreference(added.preference)}\n${overlaps}`);
        })();
      });

    prefs
      .command("rm")
      .description("Remove a preference by id")
      .argument("<id>", "e.g. p-001")
      .option("--json", "print JSON")
      .action(async (id: string, options: { json?: boolean }) => {
        const json = options.json === true;
        await guarded(context, json, () => {
          const removed = openStore(context).remove(id, { actor: "omt-cli" });
          print(context, json, { removed }, `Removed ${describePreference(removed)}\n`);
        })();
      });

    prefs
      .command("explain")
      .description("Show which preferences apply and which win over which")
      .argument("[id]", "one preference")
      .option("--json", "print JSON")
      .action(async (id: string | undefined, options: { json?: boolean }) => {
        const json = options.json === true;
        await guarded(context, json, () => {
          const entries = openStore(context).explain(id);
          print(context, json, entries, explanationLines(entries));
        })();
      });
  },
};
