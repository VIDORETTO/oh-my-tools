import { createCatalog, OmtError, type SyncReport } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { ghCredentialProvider, keyringCredentialProvider, resolveCredential, systemKeyring, type KeyringStore } from "@oh-my-tools/source-github/credentials";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import type { CliCommand, CommandContext } from "./registry.ts";

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Rate-limit waits, an early stop and the work left (AC-028). */
function formatRobustness(report: SyncReport): string[] {
  const lines: string[] = [];
  const waited = report.rateWaits.reduce((sum, w) => sum + w.waitedMs, 0);
  if (report.rateWaits.length > 0) lines.push(`Waited ${seconds(waited)} for GitHub rate limits (${report.rateWaits.length} times).`);
  if (report.stopped) {
    const after = report.stopped.resumeAfter ? ` GitHub allows more after ${report.stopped.resumeAfter}.` : "";
    lines.push(`Stopped early: ${report.stopped.message}${after} The catalog is usable; run \`omt sync\` again to continue from where it stopped.`);
    if (report.pending.length > 0) lines.push(`Pending: ${report.pending.join("; ")}.`);
  }
  return lines;
}

export function formatSyncReport(report: SyncReport): string {
  const owned = report.bySource.reduce((sum, s) => sum + s.owned, 0);
  const starred = report.bySource.reduce((sum, s) => sum + s.starred, 0);
  if (!report.changed) {
    return [
      `Nothing changed since the last sync (${seconds(report.durationMs)}).`,
      `Catalog: ${report.capabilities} capabilities.`,
      `GitHub: ${report.apiCalls} API calls (${report.graphqlCost} GraphQL points). No AI model was used.`,
      ...formatRobustness(report),
    ].join("\n");
  }
  return [
    `Synced ${report.repositories} repositories (${owned} yours, ${starred} starred) in ${seconds(report.durationMs)}.`,
    `Catalog: ${report.capabilities} capabilities${report.gone > 0 ? ` (${report.gone} repositories gone)` : ""}.`,
    `GitHub: ${report.apiCalls} API calls (${report.graphqlCost} GraphQL points). No AI model was used.`,
    ...formatRobustness(report),
  ].join("\n");
}

/** Runs one sync and prints its report; `omt init` reuses it for the first sync. */
export async function sync(context: CommandContext, options: { json: boolean; full: boolean }): Promise<void> {
  const { deps } = context;
  const keyring = (): Promise<KeyringStore> => (deps.github?.keyring ? Promise.resolve(deps.github.keyring) : systemKeyring());
  const credential = await resolveCredential([
    ghCredentialProvider(deps.github?.exec === undefined ? {} : { exec: deps.github.exec }),
    keyringCredentialProvider(keyring),
  ]);
  if (!credential) {
    throw new OmtError("auth_missing", "You are not signed in to GitHub. Run `gh auth login` (oh-my-tools reuses that session) and then `omt sync` again.", {
      hint: "gh auth login",
    });
  }
  const client = createGitHubClient(deps.github?.fetch === undefined ? { token: credential.token } : { token: credential.token, fetch: deps.github.fetch });
  const catalog = (deps.createCatalog ?? createCatalog)({ env: deps.env ?? process.env, sources: [createGitHubSource(client)] });
  const report = await catalog.sync({ full: options.full });
  context.io.stdout.write(options.json ? `${JSON.stringify(report, null, 2)}\n` : `${formatSyncReport(report)}\n`);
}

export const syncCommand: CliCommand = {
  register(program, context) {
    program
      .command("sync")
      .description("Read your GitHub repositories and stars into the local catalog (read-only).")
      .option("--json", "print the sync report as JSON")
      .option("--full", "reconcile everything, not only what changed")
      .action(async (flags: { json?: boolean; full?: boolean }) => {
        const json = flags.json === true;
        try {
          await sync(context, { json, full: flags.full === true });
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};
