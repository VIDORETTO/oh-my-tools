import { writeManagedFile } from "./files.ts";
import { sha256 } from "./manifest.ts";
import type { FileRecord, HarnessContext, PlanOptions, PlannedChange } from "./types.ts";

export type SkillState = "create" | "update" | "unchanged" | "share";

export interface SkillPlan {
  state: SkillState;
  change: PlannedChange;
  blocked?: string;
}

const recordAt = (path: string, files: FileRecord[]): FileRecord | undefined => files.find((f) => f.path === path && f.role === "skill");

/**
 * Plans the skill file at `path`. Several harnesses can share one path (`~/.agents/skills/omt/SKILL.md`):
 * when it already holds the right text because another harness installed it, this one only records co-ownership (`share`).
 */
export function planSkill(ctx: HarnessContext, path: string, options: PlanOptions): SkillPlan {
  const current = ctx.fs.readFile(path);
  const own = recordAt(path, options.entry?.files ?? []);
  const theirs = options.others.map((o) => recordAt(path, o.files)).find((r) => r !== undefined);
  const make = (state: SkillState, summary: string): SkillPlan => ({
    state,
    change: { action: state === "share" ? "create" : state, target: path, summary },
  });
  if (current === undefined) return make("create", "Install the omt skill (it only answers when you ask about tools you already have).");
  if (current.toString("utf8") === ctx.skill) {
    if (own === undefined && theirs !== undefined) return make("share", "The omt skill is already there from another harness; this harness will share it.");
    return make("unchanged", "The omt skill is already installed.");
  }
  const hash = sha256(current);
  const owned = own?.afterHash === hash || theirs?.afterHash === hash;
  if (owned || options.force) return make("update", "Update the omt skill to the current text.");
  return { ...make("unchanged", ""), blocked: `There is already a different skill file at ${path} that omt did not write.` };
}

/** Carries out a skill plan; returns the harness's file records with the skill record added or replaced. */
export function applySkill(ctx: HarnessContext, harness: string, path: string, plan: SkillPlan, files: FileRecord[], options: PlanOptions): FileRecord[] {
  if (plan.state === "unchanged") return files;
  const own = recordAt(path, files);
  const theirs = options.others.map((o) => recordAt(path, o.files)).find((r) => r !== undefined);
  const record =
    plan.state === "share" && theirs !== undefined
      ? { ...theirs, createdDirs: [...theirs.createdDirs] }
      : writeManagedFile(ctx, harness, path, "skill", ctx.skill, own ?? theirs);
  return [...files.filter((f) => !(f.path === path && f.role === "skill")), record];
}
