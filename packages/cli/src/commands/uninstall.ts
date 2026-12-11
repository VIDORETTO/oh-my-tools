import { appendAudit } from "@oh-my-tools/core";
import { HarnessError, readManifest, uninstallHarness } from "@oh-my-tools/harness";
import { harnessContext, selectAdapters } from "./install.ts";
import type { CliCommand, CommandContext } from "./registry.ts";

async function uninstall(context: CommandContext, name: string | undefined, flags: { all?: boolean }): Promise<void> {
  const selected = selectAdapters(context, name, flags.all);
  if (selected === undefined) return;
  const ctx = harnessContext(context);
  const recorded = readManifest(ctx.fs, ctx.dataDir).entries;
  const out: string[] = [];
  const err: string[] = [];
  let failed = false;
  for (const adapter of selected) {
    if (flags.all === true && recorded[adapter.id] === undefined) continue;
    try {
      const result = await uninstallHarness(adapter, ctx);
      if (result.status === "not-installed") {
        out.push(`${adapter.label}: nothing to uninstall (omt did not install it).`);
        continue;
      }
      out.push(`${adapter.label}: removed.`);
      for (const line of result.removed) out.push(`  - ${line}`);
      for (const line of result.warnings) out.push(`  Note: ${line}`);
      appendAudit(ctx.dataDir, {
        action: "uninstall",
        summary: `Removed omt from ${adapter.id}`,
        details: { harness: adapter.id, warnings: result.warnings },
      });
    } catch (error) {
      if (!(error instanceof HarnessError)) throw error;
      err.push(`${adapter.label}: ${error.message}`);
      failed = true;
    }
  }
  if (flags.all === true && out.length === 0 && err.length === 0) out.push("Nothing to uninstall: omt has not installed itself into any harness.");
  if (out.length > 0) context.io.stdout.write(`${out.join("\n")}\n`);
  if (err.length > 0) context.io.stderr.write(err.map((line) => `error: ${line}`).join("\n") + "\n");
  if (failed) context.setExitCode(1);
}

export const uninstallCommand: CliCommand = {
  register(program, context) {
    program
      .command("uninstall [harness]")
      .description("Undo `omt install`: removes only what omt added; anything you changed afterwards is kept and reported.")
      .option("--all", "uninstall from every harness omt installed into")
      .action(async (name: string | undefined, flags: { all?: boolean }) => {
        try {
          await uninstall(context, name, flags);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });
  },
};
