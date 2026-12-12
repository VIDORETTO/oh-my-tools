import type { ShowLevel, ShownCapability, UsageCommand } from "@oh-my-tools/core";
import type { CliCommand } from "./registry.ts";

interface ShowOptions {
  json?: boolean;
  usage?: boolean;
  full?: boolean;
}

export const showCommand: CliCommand = {
  register(program, context) {
    program
      .command("show")
      .description("Show a capability: summary, how to install and run it (--usage), or the whole card (--full)")
      .argument("<id>", "capability id, e.g. gh:owner/repo#path")
      .option("--usage", "add install and run commands from the manifests, with file@sha evidence")
      .option("--full", "the whole card with provenance and flags (includes --usage)")
      .option("--json", "print JSON")
      .action(async (id: string, options: ShowOptions) => {
        const json = options.json === true;
        if (id.trim() === "") {
          context.usageError("the id cannot be empty");
          return;
        }
        if (options.usage === true && options.full === true) {
          context.usageError("use either --usage or --full (--full already includes the usage)");
          return;
        }
        const level: ShowLevel = options.full === true ? "full" : options.usage === true ? "usage" : "summary";
        try {
          const shown = await context.catalog().show(id, { level });
          context.io.stdout.write(json ? `${JSON.stringify(shown, null, 2)}\n` : formatText(shown));
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};

function commandLines(title: string, list: readonly UsageCommand[]): string[] {
  return list.length === 0 ? [] : [`${title}:`, ...list.map((item) => `  ${item.command}    (${item.evidence.file}@${item.evidence.sha})`)];
}

function formatText(shown: ShownCapability): string {
  const lines = [`${shown.name}  [${[shown.kind, shown.origin, shown.tier, ...shown.flags].join(", ")}]`, `id: ${shown.id}`];
  if (shown.requestedId !== shown.id) lines.push(`(resolved from ${shown.requestedId})`);
  if (shown.status === "gone") lines.push("status: gone (deleted or no longer accessible)");
  if (shown.summary !== null) lines.push("", shown.summary);
  if (shown.usage !== undefined) {
    lines.push("");
    const found = [...commandLines("install", shown.usage.install), ...commandLines("run", shown.usage.run)];
    lines.push(...(found.length > 0 ? found : ["No install or run instructions detected in the manifests."]));
  }
  if (shown.provenance !== undefined) {
    const { source, tier, sha, extractedAt } = shown.provenance;
    lines.push("", "provenance:", `  source: ${source}`, `  tier: ${tier}`, `  sha: ${sha ?? "unknown"}`, `  extractedAt: ${extractedAt}`);
    lines.push(`flags: ${shown.flags.length > 0 ? shown.flags.join(", ") : "none"}`);
    lines.push("", "card:", JSON.stringify(shown.card, null, 2));
  }
  return `${lines.join("\n")}\n`;
}
