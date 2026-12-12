import { dirname } from "node:path";
import { HarnessError, pruneCreatedDirs, restoreManagedFile, writeManagedFile } from "./files.ts";
import { hashJson } from "./manifest.ts";
import { applySkill, planSkill } from "./shared-skill.ts";
import type {
  Detection,
  FileRecord,
  HarnessAdapter,
  HarnessContext,
  InstallPlan,
  ManifestEntry,
  McpRecord,
  PlanOptions,
  PlannedChange,
  RemoveResult,
  VerifyCheck,
} from "./types.ts";

/** How one harness stores the omt MCP entry inside its config file. */
export interface ConfigEditor {
  /** Where the entry lives (or should live) in `text`; kept in the manifest. */
  keyPath(text: string | undefined): (string | number)[];
  /** A syntax problem that makes the file unsafe to edit, or `undefined`. */
  problem(text: string): string | undefined;
  /** The omt entry currently in `text` (comparable with `hashJson`), or `undefined`. A hand-written one counts. */
  current(text: string | undefined): unknown;
  /** The entry omt wants. */
  desired(ctx: HarnessContext): unknown;
  /** New file text containing the desired entry. `replace`: a foreign entry exists and must go first (`--force`/update). */
  write(text: string | undefined, ctx: HarnessContext, replace: boolean): string;
  /** The value stored at the manifest's record location, for the "still what omt wrote?" check. */
  valueAt(text: string, record: McpRecord): unknown;
  /** Removes the entry at the manifest's record location. */
  strip(text: string, record: McpRecord): string;
}

export interface ConfigAdapterSpec {
  id: string;
  label: string;
  /** Is the harness here? Must not write. */
  detect(ctx: HarnessContext): Promise<Detection>;
  /** The config file to edit (may depend on which file already exists). */
  configPath(ctx: HarnessContext): string;
  /** Where the harness reads the skill from. */
  skillPath(ctx: HarnessContext): string;
  /** Directories besides home/dataDir the adapter writes into (e.g. `$CODEX_HOME`). */
  extraRoots?(ctx: HarnessContext): string[];
  editor: ConfigEditor;
  /** Extra note for the config change summary (e.g. which file was chosen). */
  note?(ctx: HarnessContext): string | undefined;
}

interface PlanData {
  options: PlanOptions;
  mcp: "create" | "update" | "unchanged";
  skill: ReturnType<typeof planSkill>;
}

const readText = (ctx: HarnessContext, path: string): string | undefined => ctx.fs.readFile(path)?.toString("utf8");

/** Adds the harness-specific directories to the writable roots (OT-004 guard). */
const scoped = (spec: ConfigAdapterSpec, ctx: HarnessContext): HarnessContext => ({ ...ctx, extraRoots: [...(ctx.extraRoots ?? []), ...(spec.extraRoots?.(ctx) ?? [])] });

/** Builds an adapter that edits one config file in place (no harness CLI) and installs the shared skill. */
export function createConfigAdapter(spec: ConfigAdapterSpec): HarnessAdapter {
  const { editor } = spec;
  return {
    id: spec.id,
    label: spec.label,
    detect: (ctx) => spec.detect(ctx),

    async plan(rawCtx, options): Promise<InstallPlan> {
      const ctx = scoped(spec, rawCtx);
      const path = spec.configPath(ctx);
      const text = readText(ctx, path);
      const problem = text === undefined ? undefined : editor.problem(text);
      if (problem !== undefined) {
        return { harness: spec.id, changes: [], blocked: `${path} could not be read (${problem}), so omt will not touch it. Fix or restore it, then try again.` };
      }
      const existing = editor.current(text);
      const desiredHash = hashJson(editor.desired(ctx));
      let mcp: PlanData["mcp"] = "unchanged";
      const blocked: string[] = [];
      if (existing === undefined) mcp = "create";
      else if (hashJson(existing) !== desiredHash) {
        if (options.force || options.entry?.mcp?.valueHash === hashJson(existing)) mcp = "update";
        else blocked.push(`${spec.label} already has an MCP server named "omt" that omt did not install.`);
      }
      const changes: PlannedChange[] = [];
      const note = spec.note?.(ctx);
      changes.push(
        mcp === "unchanged"
          ? { action: "unchanged", target: path, summary: `MCP server "omt" is already registered.` }
          : {
              action: text === undefined ? "create" : "update",
              target: path,
              summary: `${mcp === "update" ? "Replace" : "Add"} the "omt" MCP server in this file, leaving everything else as is (a backup is kept first).${note === undefined ? "" : ` ${note}`}`,
            },
      );
      const skill = planSkill(ctx, spec.skillPath(ctx), options);
      changes.push(skill.change);
      if (skill.blocked !== undefined) blocked.push(skill.blocked);
      const plan: InstallPlan = { harness: spec.id, changes, data: { options, mcp, skill } satisfies PlanData };
      if (blocked.length > 0) plan.blocked = `${blocked.join(" ")} Nothing was changed. Use --force to replace it.`;
      return plan;
    },

    async apply(rawCtx, plan): Promise<ManifestEntry> {
      const ctx = scoped(spec, rawCtx);
      const data = plan.data as PlanData;
      const previous = data.options.entry;
      const path = spec.configPath(ctx);
      let files: FileRecord[] = (previous?.files ?? []).map((f) => ({ ...f }));
      let mcp: McpRecord | undefined = previous?.mcp;
      if (data.mcp !== "unchanged") {
        const text = readText(ctx, path);
        const next = editor.write(text, ctx, data.mcp === "update");
        const problem = editor.problem(next);
        if (problem !== undefined) throw new HarnessError(`The edited ${path} would not be valid (${problem}), so nothing was written.`);
        const record = writeManagedFile(ctx, spec.id, path, "mcp-config", next, files.find((f) => f.role === "mcp-config" && f.path === path));
        files = [...files.filter((f) => f.role !== "mcp-config"), record];
        mcp = { configPath: path, keyPath: editor.keyPath(next), via: "file", valueHash: hashJson(editor.desired(ctx)) };
      }
      files = applySkill(ctx, spec.id, spec.skillPath(ctx), data.skill, files, data.options);
      return { harness: spec.id, installedAt: (ctx.clock?.() ?? new Date()).toISOString(), ...(mcp !== undefined ? { mcp } : {}), files };
    },

    async remove(rawCtx, entry): Promise<RemoveResult> {
      const ctx = scoped(spec, rawCtx);
      const result: RemoveResult = { removed: [], warnings: [] };
      const mcp = entry.mcp;
      if (mcp !== undefined) {
        const text = readText(ctx, mcp.configPath);
        const current = text === undefined ? undefined : editor.valueAt(text, mcp);
        if (current === undefined) result.warnings.push(`The "omt" MCP server was already gone from ${mcp.configPath}.`);
        else if (hashJson(current) !== mcp.valueHash) {
          result.warnings.push(`The "omt" MCP server in ${mcp.configPath} was changed since install, so it was left as it is.`);
        } else {
          const record = entry.files.find((f) => f.role === "mcp-config");
          const outcome = record === undefined ? undefined : restoreManagedFile(ctx, record);
          if (outcome === "restored" || outcome === "removed") result.removed.push(`Put ${mcp.configPath} back as it was before omt.`);
          else {
            ctx.fs.writeFile(mcp.configPath, editor.strip(text!, mcp));
            if (outcome === "edited") result.warnings.push(`${mcp.configPath} changed since install; only the "omt" entry was removed and everything else was kept.`);
            result.removed.push(`Removed the "omt" MCP server entry from ${mcp.configPath}.`);
          }
        }
      }
      for (const record of entry.files.filter((f) => f.role !== "mcp-config")) {
        const outcome = restoreManagedFile(ctx, record);
        if (outcome === "edited") result.warnings.push(`${record.path} was edited after install, so it was left in place.`);
        else if (outcome === "missing") pruneCreatedDirs(ctx, record);
        else result.removed.push(`Removed ${record.path}.`);
      }
      return result;
    },

    async verify(rawCtx) {
      const ctx = scoped(spec, rawCtx);
      const checks: VerifyCheck[] = [];
      const path = spec.configPath(ctx);
      const text = readText(ctx, path);
      const current = editor.current(text);
      const ok = current !== undefined && hashJson(current) === hashJson(editor.desired(ctx));
      checks.push({ name: "mcp", ok, detail: ok ? `"omt" is registered in ${path}.` : `"omt" is missing or different in ${path}.` });
      const skillPath = spec.skillPath(ctx);
      const skillOk = readText(ctx, skillPath) === ctx.skill;
      checks.push({ name: "skill", ok: skillOk, detail: skillOk ? `The skill is at ${skillPath}.` : `The skill file at ${skillPath} is missing or different.` });
      return { ok: checks.every((c) => c.ok), checks };
    },
  };
}

export async function binaryRuns(ctx: HarnessContext, command: string): Promise<boolean> {
  try {
    return (await ctx.exec(command, ["--version"])).code === 0;
  } catch {
    return false;
  }
}

/** Detection shared by the config-file adapters: the command answers `--version`, or the harness's folder exists. */
export async function detectByCommandOrDir(ctx: HarnessContext, label: string, command: string, dir: string): Promise<Detection> {
  if (await binaryRuns(ctx, command)) return { present: true, detail: `The \`${command}\` command is available.` };
  if (ctx.fs.isDirectory(dir)) return { present: true, detail: `Found ${label} settings at ${dir} (the \`${command}\` command is not on PATH).` };
  return { present: false, detail: `${label} was not found on this computer (no \`${command}\` command and no ${dir} folder).` };
}

export const parentDir = dirname;
