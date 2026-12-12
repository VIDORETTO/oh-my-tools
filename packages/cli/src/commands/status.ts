import type { CatalogStatus } from "@oh-my-tools/core";
import type { CliCommand } from "./registry.ts";

function list(entries: [string, number][]): string {
  const shown = entries.filter(([, n]) => n > 0).map(([name, n]) => `${name} ${n}`);
  return shown.length > 0 ? shown.join(", ") : "none";
}

/** Plain-text status (FR-011): the same information as `--json`. */
export function formatStatus(status: CatalogStatus): string {
  if (status.lastSync === null) {
    return ["No sync yet. Run `omt sync` to build your catalog.", `Pending: ${status.pending.join(", ") || "nothing"}.`, ""].join("\n");
  }
  const rate =
    status.rate.remaining === null
      ? "GitHub quota: unknown."
      : `GitHub quota: ${status.rate.remaining} of ${status.rate.limit ?? "?"} left${status.rate.resetAt ? ` (resets ${status.rate.resetAt})` : ""}.`;
  const lines = [
    `Last sync: ${status.lastSync}${status.lastFullSync ? ` (last full reconciliation ${status.lastFullSync})` : ""}.`,
    `Pending: ${status.pending.length > 0 ? status.pending.join(", ") : "nothing"}.`,
    rate,
    `Capabilities: ${status.counts.active} active (${list(Object.entries(status.counts.byOrigin))}); tiers: ${list(Object.entries(status.counts.byTier))}; gone: ${status.counts.gone}.`,
  ];
  if (status.errors.length === 0) lines.push("Recent errors: none.");
  else lines.push("Recent errors:", ...status.errors.map((e) => `  ${e.at}  ${e.source}  ${e.code}: ${e.message}`));
  return `${lines.join("\n")}\n`;
}

export const statusCommand: CliCommand = {
  register(program, context) {
    program
      .command("status")
      .description("Show the last sync, pending work, recent errors, API quota and catalog counts")
      .option("--json", "print JSON")
      .action(async (options: { json?: boolean }) => {
        const json = options.json === true;
        try {
          const status = await context.catalog().status();
          context.io.stdout.write(json ? `${JSON.stringify(status, null, 2)}\n` : formatStatus(status));
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};
