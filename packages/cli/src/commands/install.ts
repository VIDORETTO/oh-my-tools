import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { appendAudit, createPreferenceStore, resolveCatalogPaths } from "@oh-my-tools/core";
import {
  adapters,
  adapterIds,
  getAdapter,
  HarnessError,
  installHarness,
  loadSkill,
  nodeExec,
  nodeFs,
  renderSkill,
  type HarnessAdapter,
  type HarnessContext,
  type InstallResult,
  type ProactivitySeam,
} from "@oh-my-tools/harness";
import type { CliCommand, CommandContext } from "./registry.ts";

/** `.ts` when running from the repo's sources, `.js` when running the compiled package installed from npm. */
const EXT = import.meta.url.endsWith(".ts") ? ".ts" : ".js";
/** Absolute path of this package's own `bin` (src/bin.ts in the repo, dist/bin.js from npm): what harness configs launch (OT-006). */
export const BIN_PATH = fileURLToPath(new URL(`../bin${EXT}`, import.meta.url));
/** Absolute path of the proactive hook entry (`--proactive`), next to the bin. */
export const HOOK_PATH = fileURLToPath(new URL(`../hook${EXT}`, import.meta.url));
/** First argument of every command written to a harness config: Node's SQLite ExperimentalWarning must not reach harness logs (FD-003). */
export const NODE_FLAGS = ["--disable-warning=ExperimentalWarning"] as const;

/** The global proactivity preference, kept in the core preference store (audited, same file as `omt prefs`). */
export function corePreferenceSeam(dataDir: string): ProactivitySeam {
  const store = () => createPreferenceStore({ dataDir, project: null });
  return {
    current() {
      const { level, preference } = store().resolveEffective().proactivity;
      return { level, explicit: preference !== null };
    },
    enable() {
      if (store().resolveEffective().proactivity.preference !== null) return null;
      const { preference } = store().add({ kind: "proactivity", level: "contextual", scope: "global", source: "user", statement: "Suggest tools proactively (set by `omt install claude-code --proactive`)." });
      return preference.id;
    },
    disable(id) {
      try {
        store().remove(id, { actor: "omt uninstall" });
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * The only place that resolves the real home, file system and processes. Tests inject all of them
 * through `deps.harness`, so nothing under test can reach `~/.claude` and friends (OT-004).
 */
export function harnessContext(context: CommandContext): HarnessContext {
  const injected = context.deps.harness ?? {};
  const mcp = injected.mcp ?? { command: process.execPath, args: [...NODE_FLAGS, BIN_PATH, "mcp"] };
  const dataDir = resolveCatalogPaths({ env: context.deps.env ?? process.env }).dataDir;
  return {
    home: injected.home ?? homedir(),
    dataDir,
    fs: injected.fs ?? nodeFs,
    exec: injected.exec ?? nodeExec,
    mcp,
    skill: renderSkill(injected.skill ?? loadSkill(), mcp),
    env: context.deps.env ?? process.env,
    hook: injected.hook ?? { command: process.execPath, args: [...NODE_FLAGS, HOOK_PATH] },
    proactivity: injected.proactivity ?? corePreferenceSeam(dataDir),
  };
}

/** Resolves `<harness>` or `--all` into adapters; reports usage problems itself and returns `undefined`. */
export function selectAdapters(context: CommandContext, name: string | undefined, all: boolean | undefined): readonly HarnessAdapter[] | undefined {
  if (all === true) return adapters;
  if (name === undefined) {
    context.usageError(`say which harness to use, or --all (harnesses: ${adapterIds.join(", ")})`);
    return undefined;
  }
  const adapter = getAdapter(name);
  if (adapter === undefined) {
    context.usageError(`unknown harness "${name}" (harnesses: ${adapterIds.join(", ")})`);
    return undefined;
  }
  return [adapter];
}

function report(adapter: HarnessAdapter, result: InstallResult, out: string[], err: string[]): "ok" | "failed" | "absent" {
  const label = adapter.label;
  // Notes about a preference the user already set are "unchanged" but worth reading.
  const changes = (result.plan?.changes ?? []).filter((c) => c.action !== "unchanged" || c.target.startsWith("preference:"));
  switch (result.status) {
    case "absent":
      err.push(`${label} was not found on this computer. ${result.detection.detail} Nothing was changed.`);
      return "absent";
    case "blocked":
      err.push(`${label}: ${result.plan?.blocked ?? "install blocked."}`);
      return "failed";
    case "unchanged":
      out.push(`${label}: already installed, nothing to change.`);
      return "ok";
    case "planned":
      out.push(`${label}: dry run, nothing was changed. This is what \`omt install ${adapter.id}\` would do:`);
      for (const c of changes) out.push(`  - ${c.summary}\n    ${c.target}`);
      return "ok";
    case "installed":
      out.push(`${label}: installed.`);
      for (const c of changes) out.push(`  - ${c.summary}\n    ${c.target}`);
      for (const check of result.verify?.checks ?? []) if (!check.ok) out.push(`  Warning: ${check.detail}`);
      out.push(`  To undo it: \`omt uninstall ${adapter.id}\`.`);
      return "ok";
  }
}

async function install(context: CommandContext, name: string | undefined, flags: { all?: boolean; dryRun?: boolean; force?: boolean; proactive?: boolean }): Promise<void> {
  const selected = selectAdapters(context, name, flags.all);
  if (selected === undefined) return;
  if (flags.proactive === true && flags.all !== true && name !== "claude-code") {
    context.usageError("--proactive is only available for claude-code (the other harnesses have no hook yet)");
    return;
  }
  const ctx = harnessContext(context);
  const out: string[] = [];
  const err: string[] = [];
  let failed = false;
  let present = 0;
  const absent: string[] = [];
  for (const adapter of selected) {
    let result: InstallResult;
    try {
      result = await installHarness(adapter, ctx, { dryRun: flags.dryRun === true, force: flags.force === true, proactive: flags.proactive === true });
    } catch (error) {
      if (!(error instanceof HarnessError)) throw error;
      err.push(`${adapter.label}: ${error.message}`);
      failed = true;
      continue;
    }
    if (result.status === "absent" && flags.all === true) {
      absent.push(adapter.label);
      continue;
    }
    present += result.status === "absent" ? 0 : 1;
    const outcome = report(adapter, result, out, err);
    if (outcome !== "ok") failed = true;
    if (result.status === "installed") {
      appendAudit(ctx.dataDir, {
        action: "install",
        summary: `Installed omt into ${adapter.id}`,
        details: { harness: adapter.id, files: result.entry?.files.map((f) => f.path) ?? [], mcpVia: result.entry?.mcp?.via ?? null },
      });
    }
  }
  if (flags.all === true) {
    if (absent.length > 0) out.push(`Not found on this computer (skipped): ${absent.join(", ")}.`);
    if (present === 0) {
      err.push("No supported harness was found on this computer. Nothing was changed.");
      failed = true;
    }
  }
  if (out.length > 0) context.io.stdout.write(`${out.join("\n")}\n`);
  if (err.length > 0) context.io.stderr.write(err.map((line) => `error: ${line}`).join("\n") + "\n");
  if (failed) context.setExitCode(1);
}

export const installCommand: CliCommand = {
  register(program, context) {
    program
      .command("install [harness]")
      .description(`Connect omt to a coding agent (${adapterIds.join(", ")}): adds its MCP server and skill. Every change can be undone with \`omt uninstall\`.`)
      .option("--all", "install into every supported harness found on this computer")
      .option("--dry-run", "show what would change without changing anything")
      .option("--proactive", "claude-code only: also add the opt-in hook that lets omt mention matching tools while you work")
      .option("--force", "replace an existing \"omt\" entry that omt did not install")
      .action(async (name: string | undefined, flags: { all?: boolean; dryRun?: boolean; force?: boolean; proactive?: boolean }) => {
        try {
          await install(context, name, flags);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });
  },
};
