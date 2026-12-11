import { join } from "node:path";
import { appendAudit } from "../audit/audit.ts";
import { OmtError } from "../errors.ts";
import type { Project } from "../project.ts";
import { conflicts, resolvePreferences, scopeKind, type EffectivePreferences, type PreferenceExplanation, type ScopeKind } from "./precedence.ts";
import { describePreference, describeTarget, invalid, parseNewPreference, PreferenceSchema, type NewPreference, type Preference } from "./schema.ts";
import { readPreferencesFile, writePreferencesFile } from "./toml.ts";

export const PREFERENCES_FILE = "preferences.toml";
/** Folder inside a project's root that holds its `preferences.toml`. */
export const PROJECT_DIR = ".oh-my-tools";

export interface PreferenceStoreOptions {
  /** Data directory: `<dataDir>/preferences.toml` is the global file and `logs/audit.jsonl` the audit log. */
  dataDir: string;
  /** The working project (`resolveProject`); absent or null means no project scope (AC-011). */
  project?: Project | null;
  /** Enables the `session` scope, kept in this store's memory only (AC-008). The MCP server turns it on; the CLI does not. */
  session?: boolean;
  /** `block` target check; `add` refuses a capability it says does not exist (AC-011). Absent: not checked. */
  capabilityExists?: (id: string) => boolean;
  clock?: () => Date;
}

export interface AddResult {
  preference: Preference;
  /** Preferences in other scopes with the same target, which this one overrides or loses to; `explain` says which wins. */
  overlaps: Preference[];
}

/** The one place that reads and writes preferences (CLI `omt prefs`, MCP `manage_preferences`, `catalog.find`). */
export interface PreferenceStore {
  /** Everything in effect scope for the working project: global, project, session, in that order. */
  list(filter?: { scope?: ScopeKind }): Preference[];
  /** Validates, refuses conflicts in the same scope, persists (global/project) and audits. Throws `preference_invalid` or `preference_conflict`. */
  add(input: NewPreference): AddResult;
  /** Removes by id and audits. Throws `preference_invalid` for an unknown id. */
  remove(id: string, options?: { actor?: string }): Preference;
  /** Why each preference applies or not; one id narrows it to that one. */
  explain(id?: string): PreferenceExplanation[];
  /** What `find` applies after precedence. `project` overrides the store's own for this call. */
  resolveEffective(options?: { project?: Project | null }): EffectivePreferences;
}

export function globalPreferencesPath(dataDir: string): string {
  return join(dataDir, PREFERENCES_FILE);
}

export function projectPreferencesPath(project: Project): string {
  return join(project.root, PROJECT_DIR, PREFERENCES_FILE);
}

const projectScope = (project: Project) => `project:${project.id}`;

export function createPreferenceStore(options: PreferenceStoreOptions): PreferenceStore {
  const clock = options.clock ?? (() => new Date());
  const sessionEnabled = options.session === true;
  let session: Preference[] = [];

  /** Files are read on every call, so two processes see each other's writes. */
  function load(project: Project | null | undefined): { global: Preference[]; project: Preference[]; session: Preference[] } {
    const global = readPreferencesFile(globalPreferencesPath(options.dataDir));
    for (const preference of global) {
      if (preference.scope !== "global") throw invalid(`${globalPreferencesPath(options.dataDir)}: ${preference.id} has scope "${preference.scope}", but this file only holds "global".`);
    }
    // The file's location decides the project; a renamed remote must not hide a `block`.
    const inProject = project ? readPreferencesFile(projectPreferencesPath(project)).map((p) => ({ ...p, scope: projectScope(project) })) : [];
    return { global, project: inProject, session };
  }

  const everything = (project: Project | null | undefined) => {
    const loaded = load(project);
    return [...loaded.global, ...loaded.project, ...loaded.session];
  };

  function nextId(all: readonly Preference[]): string {
    const highest = all.reduce((max, p) => Math.max(max, Number(p.id.slice(2))), 0);
    return `p-${String(highest + 1).padStart(3, "0")}`;
  }

  function resolveScope(requested: string | undefined): string {
    const scope = requested ?? "global";
    if (scope === "global") return scope;
    if (scope === "session") {
      if (!sessionEnabled) throw invalid("There is no session here: the session scope exists only while `omt mcp` runs. Use global or project.");
      return scope;
    }
    const project = options.project ?? null;
    if (scope === "project" || scope.startsWith("project:")) {
      if (project === null) throw invalid("The project scope needs a project: run this inside a git repository.");
      if (scope !== "project" && scope !== projectScope(project)) {
        throw invalid(`The scope "${scope}" is not the working project (${projectScope(project)}); project preferences are saved in the project itself.`);
      }
      return projectScope(project);
    }
    throw invalid(`Unknown scope "${scope}". Use global, project or session.`);
  }

  function audit(action: string, summary: string, preference: Preference, actor: string | undefined): void {
    appendAudit(
      options.dataDir,
      { action, summary, details: { id: preference.id, kind: preference.kind, scope: preference.scope, preference, ...(actor === undefined ? {} : { actor }) } },
      { clock },
    );
  }

  function persist(scope: string, preferences: Preference[]): void {
    if (scope === "session") session = preferences;
    else if (scope === "global") writePreferencesFile(globalPreferencesPath(options.dataDir), preferences);
    else writePreferencesFile(projectPreferencesPath(options.project!), preferences);
  }

  return {
    list(filter) {
      const all = everything(options.project);
      return filter?.scope === undefined ? all : all.filter((p) => scopeKind(p.scope) === filter.scope);
    },

    add(input) {
      const parsed = parseNewPreference(input);
      const scope = resolveScope(parsed.scope);
      if (parsed.kind === "block" && options.capabilityExists !== undefined) {
        const ids = [parsed.target.capability].flat();
        const missing = ids.filter((id) => id !== undefined && !options.capabilityExists!(id));
        if (missing.length > 0) throw invalid(`There is no capability ${missing.map((id) => `"${id}"`).join(", ")} in the catalog. Check the id with \`omt find\`.`);
      }
      const all = everything(options.project);
      const { scope: _requested, ...rest } = parsed;
      const draft = { ...rest, id: nextId(all), scope, created_at: clock().toISOString() };
      const checked = PreferenceSchema.safeParse(draft);
      if (!checked.success) throw invalid(`Invalid preference: ${checked.error.message}`);
      const preference = checked.data;

      const clash = all.find((existing) => conflicts(existing, preference));
      if (clash !== undefined) {
        throw new OmtError("preference_conflict", `This conflicts with ${describePreference(clash)} in the same scope. Remove ${clash.id} first, or add this one in another scope.`, {
          hint: `omt prefs rm ${clash.id}`,
        });
      }
      const overlaps = all.filter((existing) => existing.scope !== scope && (existing.kind === "proactivity" ? preference.kind === "proactivity" : preference.kind !== "proactivity" && sameTarget(existing, preference)));

      const sameScope = all.filter((p) => p.scope === scope);
      persist(scope, [...sameScope, preference]);
      audit("preferences.add", `Added ${describePreference(preference)}`, preference, preference.created_by);
      return { preference, overlaps };
    },

    remove(id, removeOptions) {
      const all = everything(options.project);
      const found = all.find((p) => p.id === id);
      if (found === undefined) throw invalid(`There is no preference "${id}" here. \`omt prefs list\` shows the ids.`);
      persist(found.scope, all.filter((p) => p.scope === found.scope && p.id !== id));
      audit("preferences.remove", `Removed ${describePreference(found)}`, found, removeOptions?.actor);
      return found;
    },

    explain(id) {
      const explanations = resolvePreferences(everything(options.project)).explanations;
      if (id === undefined) return explanations;
      const one = explanations.find((entry) => entry.preference.id === id);
      if (one === undefined) throw invalid(`There is no preference "${id}" here. \`omt prefs list\` shows the ids.`);
      return [one];
    },

    resolveEffective(effectiveOptions) {
      const project = effectiveOptions?.project === undefined ? options.project : effectiveOptions.project;
      return resolvePreferences(everything(project));
    },
  };
}

function sameTarget(a: Preference, b: Preference): boolean {
  return a.kind !== "proactivity" && b.kind !== "proactivity" && describeTarget(a.target) === describeTarget(b.target);
}
