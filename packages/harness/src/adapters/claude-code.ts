import { join } from "node:path";
import { getJsonValue, parseJsonc, removeJsonValue, setJsonValue } from "../editors/json.ts";
import { backupFile, HarnessError, pruneCreatedDirs, restoreManagedFile, writeManagedFile } from "../files.ts";
import { hashJson, sha256 } from "../manifest.ts";
import { applyHook, planHook, removeHook, verifyHook, type HookPlan } from "./claude-code-hook.ts";
import { applySkill, planSkill, type SkillPlan } from "../shared-skill.ts";
import type { FileRecord, HarnessAdapter, HarnessContext, InstallPlan, ManifestEntry, McpRecord, PlanOptions, PlannedChange, RemoveResult, VerifyCheck } from "../types.ts";

export const CLAUDE_CODE_ID = "claude-code";
const SERVER_NAME = "omt";
const KEY_PATH = ["mcpServers", SERVER_NAME];

const configPath = (ctx: HarnessContext): string => join(ctx.home, ".claude.json");
const skillPath = (ctx: HarnessContext): string => join(ctx.home, ".claude", "skills", "omt", "SKILL.md");
const desiredServer = (ctx: HarnessContext): { command: string; args: string[] } => ({ command: ctx.mcp.command, args: [...ctx.mcp.args] });

async function claudeAvailable(ctx: HarnessContext): Promise<boolean> {
  try {
    return (await ctx.exec("claude", ["--version"])).code === 0;
  } catch {
    return false;
  }
}

interface PlanData {
  via: "cli" | "file";
  mcp: "create" | "update" | "unchanged";
  skillPlan: SkillPlan;
  hookPlan: HookPlan;
  options: PlanOptions;
  previous?: ManifestEntry | undefined;
}

export const claudeCodeAdapter: HarnessAdapter = {
  id: CLAUDE_CODE_ID,
  label: "Claude Code",

  async detect(ctx) {
    if (await claudeAvailable(ctx)) return { present: true, detail: "The `claude` command is available." };
    if (ctx.fs.isDirectory(join(ctx.home, ".claude")) || ctx.fs.exists(configPath(ctx))) {
      return { present: true, detail: "Found Claude Code settings in your home folder (the `claude` command is not on PATH)." };
    }
    return { present: false, detail: "Claude Code was not found on this computer (no `claude` command and no ~/.claude folder)." };
  },

  async plan(ctx, options) {
    const { entry, force } = options;
    const harness = CLAUDE_CODE_ID;
    const config = ctx.fs.readFile(configPath(ctx))?.toString("utf8");
    if (config !== undefined && parseJsonc(config).errors.length > 0) {
      return { harness, changes: [], blocked: `${configPath(ctx)} is not valid JSON, so omt will not touch it. Fix or restore it, then try again.` };
    }
    const via = (await claudeAvailable(ctx)) ? "cli" : "file";
    const desired = desiredServer(ctx);
    const existing = config === undefined ? undefined : getJsonValue(config, KEY_PATH);
    const changes: PlannedChange[] = [];
    const blocked: string[] = [];
    const skill = planSkill(ctx, skillPath(ctx), options);
    const hook = planHook(ctx, options);
    const data: PlanData = { via, mcp: "unchanged", skillPlan: skill, hookPlan: hook, options, previous: entry };

    if (existing === undefined) data.mcp = "create";
    else if (hashJson(existing) !== hashJson(desired)) {
      if (force || entry?.mcp?.valueHash === hashJson(existing)) data.mcp = "update";
      else blocked.push(`Claude Code already has an MCP server named "omt" that omt did not install.`);
    }
    const server = JSON.stringify(desired);
    if (data.mcp === "unchanged") changes.push({ action: "unchanged", target: configPath(ctx), summary: `MCP server "omt" is already registered.` });
    else if (via === "cli") {
      changes.push({
        action: "run",
        target: `claude mcp add-json --scope user omt ${server}`,
        summary: `${data.mcp === "update" ? "Replace" : "Register"} the MCP server "omt" for your user (a backup of ~/.claude.json is kept first).`,
      });
    } else {
      changes.push({
        action: config === undefined ? "create" : "update",
        target: configPath(ctx),
        summary: `The \`claude\` command is not available, so add the "omt" entry under mcpServers in this file, leaving everything else as is.`,
      });
    }

    changes.push(skill.change);
    if (skill.blocked !== undefined) blocked.push(skill.blocked);
    changes.push(...hook.changes);
    if (hook.blocked !== undefined) blocked.push(hook.blocked);

    const plan: InstallPlan = { harness, changes, data };
    if (blocked.length > 0) plan.blocked = `${blocked.join(" ")} Nothing was changed. Use --force to replace it.`;
    return plan;
  },

  async apply(ctx, plan) {
    const data = plan.data as PlanData;
    const previous = data.previous;
    const path = configPath(ctx);
    const files: FileRecord[] = (previous?.files ?? []).map((f) => ({ ...f }));
    let mcp: McpRecord | undefined = previous?.mcp;
    const desired = desiredServer(ctx);
    const valueHash = hashJson(desired);

    if (data.mcp !== "unchanged") {
      const prevConfigRecord = files.find((f) => f.role === "mcp-config");
      if (data.via === "cli") {
        const backup = previous?.mcp?.backup ?? backupFile(ctx, CLAUDE_CODE_ID, path);
        if (data.mcp === "update") await run(ctx, ["mcp", "remove", SERVER_NAME, "--scope", "user"]);
        await run(ctx, ["mcp", "add-json", "--scope", "user", SERVER_NAME, JSON.stringify(desired)]);
        mcp = { configPath: path, keyPath: KEY_PATH, via: "cli", valueHash, ...(backup !== undefined ? { backup } : {}) };
      } else {
        const text = ctx.fs.readFile(path)?.toString("utf8") ?? "";
        const record = writeManagedFile(ctx, CLAUDE_CODE_ID, path, "mcp-config", setJsonValue(text, KEY_PATH, desired), prevConfigRecord);
        files.splice(0, files.length, ...files.filter((f) => f.role !== "mcp-config"), record);
        mcp = { configPath: path, keyPath: KEY_PATH, via: "file", valueHash };
      }
    }
    const withSkill = applySkill(ctx, CLAUDE_CODE_ID, skillPath(ctx), data.skillPlan, files, data.options);
    const withHook = applyHook(ctx, data.hookPlan, previous, withSkill);
    return { harness: CLAUDE_CODE_ID, installedAt: (ctx.clock?.() ?? new Date()).toISOString(), ...(mcp !== undefined ? { mcp } : {}), ...(withHook.hook !== undefined ? { hook: withHook.hook } : {}), files: withHook.files };
  },

  async remove(ctx, entry) {
    const result: RemoveResult = { removed: [], warnings: [] };
    const mcp = entry.mcp;
    if (mcp !== undefined) {
      const text = ctx.fs.readFile(mcp.configPath)?.toString("utf8");
      const current = text === undefined ? undefined : getJsonValue(text, mcp.keyPath);
      if (current === undefined) result.warnings.push(`The "omt" MCP server was already gone from ${mcp.configPath}.`);
      else if (hashJson(current) !== mcp.valueHash) {
        result.warnings.push(`The "omt" MCP server in ${mcp.configPath} was changed since install, so it was left as it is.`);
      } else {
        const record = entry.files.find((f) => f.role === "mcp-config");
        const outcome = mcp.via === "file" && record !== undefined ? restoreManagedFile(ctx, record) : undefined;
        if (outcome === "restored" || outcome === "removed") result.removed.push(`Put ${mcp.configPath} back as it was before omt.`);
        else if (mcp.via === "cli" && (await tryCli(ctx, ["mcp", "remove", SERVER_NAME, "--scope", "user"]))) {
          result.removed.push(`Removed the "omt" MCP server from Claude Code.`);
        } else {
          if (text !== undefined) ctx.fs.writeFile(mcp.configPath, removeJsonValue(text, mcp.keyPath));
          if (outcome === "edited") result.warnings.push(`${mcp.configPath} changed since install; only the "omt" entry was removed and everything else was kept.`);
          result.removed.push(`Removed the "omt" MCP server entry from ${mcp.configPath}.`);
        }
      }
    }
    removeHook(ctx, entry, result);
    for (const record of entry.files.filter((f) => f.role !== "mcp-config" && f.role !== "settings")) {
      const outcome = restoreManagedFile(ctx, record);
      if (outcome === "edited") result.warnings.push(`${record.path} was edited after install, so it was left in place.`);
      else if (outcome === "missing") pruneCreatedDirs(ctx, record);
      else result.removed.push(`Removed ${record.path}.`);
    }
    return result;
  },

  async verify(ctx, entry) {
    const checks: VerifyCheck[] = [];
    const text = ctx.fs.readFile(configPath(ctx))?.toString("utf8");
    const current = text === undefined ? undefined : getJsonValue(text, KEY_PATH);
    const mcpOk = current !== undefined && hashJson(current) === hashJson(desiredServer(ctx));
    checks.push({ name: "mcp", ok: mcpOk, detail: mcpOk ? `"omt" is registered in ${configPath(ctx)}.` : `"omt" is missing or different in ${configPath(ctx)}.` });
    const skill = ctx.fs.readFile(skillPath(ctx))?.toString("utf8");
    const skillOk = skill === ctx.skill;
    checks.push({ name: "skill", ok: skillOk, detail: skillOk ? `The skill is at ${skillPath(ctx)}.` : `The skill file at ${skillPath(ctx)} is missing or different.` });
    const hookCheck = verifyHook(ctx, entry);
    if (hookCheck !== undefined) checks.push(hookCheck);
    return { ok: checks.every((c) => c.ok), checks };
  },
};

async function tryCli(ctx: HarnessContext, args: string[]): Promise<boolean> {
  try {
    return (await ctx.exec("claude", args)).code === 0;
  } catch {
    return false;
  }
}

async function run(ctx: HarnessContext, args: string[]): Promise<void> {
  const result = await ctx.exec("claude", args);
  if (result.code !== 0) throw new HarnessError(`\`claude ${args.slice(0, 2).join(" ")}\` failed (${result.stderr.trim() || `exit ${result.code}`}). Nothing else was changed.`);
}
