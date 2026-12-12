import { join } from "node:path";
import { appendJsonItem, getJsonValue, parseJsonc, removeJsonItem, removeJsonValue, type JsonPath } from "../editors/json.ts";
import { restoreManagedFile, writeManagedFile } from "../files.ts";
import { hashJson } from "../manifest.ts";
import type { FileRecord, HarnessContext, HookRecord, ManifestEntry, PlanOptions, PlannedChange, RemoveResult, VerifyCheck } from "../types.ts";

/**
 * The opt-in proactive hook (`omt install claude-code --proactive`, Q-17): one `UserPromptSubmit` group in the user's
 * `~/.claude/settings.json`, in exec form (`command` + `args`, no shell, so Windows paths need no quoting) with a 5 s
 * timeout, plus the global `proactivity = contextual` preference through the injected seam.
 */

const HOOK_PATH: JsonPath = ["hooks", "UserPromptSubmit"];
export const HOOK_TIMEOUT_S = 5;

export const settingsPath = (ctx: HarnessContext): string => join(ctx.home, ".claude", "settings.json");

/** The group omt owns; its hash is what the manifest remembers. */
export function hookGroup(ctx: HarnessContext): unknown {
  return { hooks: [{ type: "command", command: ctx.hook!.command, args: [...ctx.hook!.args], timeout: HOOK_TIMEOUT_S }] };
}

export interface HookPlan {
  /** `none`: not asked for. */
  state: "create" | "update" | "unchanged" | "none";
  changes: PlannedChange[];
  blocked?: string;
}

const read = (ctx: HarnessContext): string | undefined => ctx.fs.readFile(settingsPath(ctx))?.toString("utf8");
const groups = (text: string | undefined): unknown[] | undefined => {
  const value = text === undefined ? undefined : getJsonValue(text, HOOK_PATH);
  return Array.isArray(value) ? value : undefined;
};
const indexOfHash = (list: unknown[] | undefined, hash: string | undefined): number => (hash === undefined || list === undefined ? -1 : list.findIndex((g) => hashJson(g) === hash));

export function planHook(ctx: HarnessContext, options: PlanOptions): HookPlan {
  if (options.proactive !== true) return { state: "none", changes: [] };
  const path = settingsPath(ctx);
  if (ctx.hook === undefined) return { state: "none", changes: [], blocked: "omt does not know the command that starts its hook, so the proactive hook cannot be installed." };
  const text = read(ctx);
  if (text !== undefined && parseJsonc(text).errors.length > 0) {
    return { state: "none", changes: [], blocked: `${path} is not valid JSON, so omt will not touch it. Fix or restore it, then try again.` };
  }
  if (text !== undefined && getJsonValue(text, HOOK_PATH) !== undefined && groups(text) === undefined) {
    return { state: "none", changes: [], blocked: `${path} has a "hooks.UserPromptSubmit" that is not a list, so omt will not touch it.` };
  }
  const list = groups(text);
  const wanted = hashJson(hookGroup(ctx));
  let state: HookPlan["state"] = "create";
  if (indexOfHash(list, wanted) !== -1) state = "unchanged";
  else if (indexOfHash(list, options.entry?.hook?.valueHash) !== -1) state = "update";

  const changes: PlannedChange[] = [];
  changes.push(
    state === "unchanged"
      ? { action: "unchanged", target: path, summary: "The proactive hook is already installed." }
      : {
          action: text === undefined ? "create" : "update",
          target: path,
          summary: `${state === "update" ? "Replace" : "Add"} one UserPromptSubmit hook (experimental proactive suggestions, 5 s timeout) in this file, leaving everything else as is (a backup is kept first).`,
        },
  );
  if (options.entry?.hook?.preferenceId === undefined && ctx.proactivity !== undefined && state !== "unchanged") {
    const current = ctx.proactivity.current();
    if (!current.explicit) {
      changes.push({ action: "update", target: "preference: proactivity", summary: "Set the global proactivity preference to contextual, so the hook may suggest (undo: `omt uninstall`, or `omt prefs`)." });
    } else if (current.level !== "contextual" && current.level !== "proactive") {
      changes.push({
        action: "unchanged",
        target: "preference: proactivity",
        summary: `You already set proactivity to ${current.level}, so omt leaves it: the hook stays silent until you change it (\`omt prefs add proactivity --level contextual\`).`,
      });
    }
  }
  return { state, changes };
}

/** Writes the hook (when planned) and returns what the manifest entry must hold for it. */
export function applyHook(ctx: HarnessContext, plan: HookPlan, previous: ManifestEntry | undefined, files: FileRecord[]): { hook: HookRecord | undefined; files: FileRecord[] } {
  if (plan.state === "none" || plan.state === "unchanged") return { hook: previous?.hook, files };
  const path = settingsPath(ctx);
  let text = read(ctx) ?? "";
  if (plan.state === "update") {
    const at = indexOfHash(groups(text), previous?.hook?.valueHash);
    if (at !== -1) text = removeJsonItem(text, HOOK_PATH, at);
  }
  const group = hookGroup(ctx);
  const record = writeManagedFile(ctx, "claude-code", path, "settings", appendJsonItem(text, HOOK_PATH, group), files.find((f) => f.role === "settings"));
  const preferenceId = previous?.hook?.preferenceId ?? ctx.proactivity?.enable() ?? undefined;
  return {
    hook: { configPath: path, valueHash: hashJson(group), ...(preferenceId !== undefined ? { preferenceId } : {}) },
    files: [...files.filter((f) => f.role !== "settings"), record],
  };
}

export function removeHook(ctx: HarnessContext, entry: ManifestEntry, result: RemoveResult): void {
  const hook = entry.hook;
  if (hook === undefined) return;
  const text = ctx.fs.readFile(hook.configPath)?.toString("utf8");
  const list = groups(text);
  const at = indexOfHash(list, hook.valueHash);
  if (at === -1) {
    result.warnings.push(
      list === undefined || !list.some((g) => /hook\.[tj]s/.test(JSON.stringify(g)))
        ? `The omt hook was already gone from ${hook.configPath}.`
        : `The omt hook in ${hook.configPath} was changed since install, so it was left as it is.`,
    );
  } else {
    const record = entry.files.find((f) => f.role === "settings");
    const outcome = record === undefined ? undefined : restoreManagedFile(ctx, record);
    if (outcome === "restored" || outcome === "removed") result.removed.push(`Put ${hook.configPath} back as it was before the omt hook.`);
    else {
      let next = removeJsonItem(text!, HOOK_PATH, at);
      if (groups(next)?.length === 0) next = removeJsonValue(next, HOOK_PATH);
      const rest = getJsonValue(next, ["hooks"]);
      if (rest !== null && typeof rest === "object" && Object.keys(rest).length === 0) next = removeJsonValue(next, ["hooks"]);
      ctx.fs.writeFile(hook.configPath, next);
      if (outcome === "edited") result.warnings.push(`${hook.configPath} changed since install; only the omt hook was removed and everything else was kept.`);
      result.removed.push(`Removed the omt hook from ${hook.configPath}.`);
    }
  }
  if (hook.preferenceId !== undefined) {
    if (ctx.proactivity?.disable(hook.preferenceId) === true) result.removed.push(`Removed the proactivity preference ${hook.preferenceId} that omt added.`);
    else result.warnings.push(`The proactivity preference ${hook.preferenceId} that omt added was already gone, or could not be reached; check \`omt prefs list\`.`);
  }
}

export function verifyHook(ctx: HarnessContext, entry: ManifestEntry | undefined): VerifyCheck | undefined {
  if (entry?.hook === undefined || ctx.hook === undefined) return undefined;
  const ok = indexOfHash(groups(read(ctx)), hashJson(hookGroup(ctx))) !== -1;
  return { name: "hook", ok, detail: ok ? `The proactive hook is in ${settingsPath(ctx)}.` : `The proactive hook is missing or different in ${settingsPath(ctx)}.` };
}
