import { readManifest, writeManifest } from "./manifest.ts";
import type { Detection, HarnessAdapter, HarnessContext, InstallPlan, Manifest, ManifestEntry, VerifyResult } from "./types.ts";

export type InstallStatus = "absent" | "blocked" | "unchanged" | "planned" | "installed";

export interface InstallResult {
  harness: string;
  status: InstallStatus;
  detection: Detection;
  plan?: InstallPlan;
  entry?: ManifestEntry;
  verify?: VerifyResult;
}

export interface InstallOptions {
  /** Plan only: nothing is written, no tool is run. */
  dryRun?: boolean;
  /** Overwrite a same-name entry omt does not own. */
  force?: boolean;
  /** Opt-in proactive hook (Claude Code only). */
  proactive?: boolean;
}

export interface UninstallResult {
  harness: string;
  status: "removed" | "not-installed";
  removed: string[];
  warnings: string[];
}

function othersOf(manifest: Manifest, id: string): ManifestEntry[] {
  return Object.values(manifest.entries).filter((e) => e.harness !== id);
}

/** detect -> plan -> (apply -> manifest -> verify). Idempotent: an install that would change nothing writes nothing. */
export async function installHarness(adapter: HarnessAdapter, ctx: HarnessContext, options: InstallOptions = {}): Promise<InstallResult> {
  const detection = await adapter.detect(ctx);
  if (!detection.present) return { harness: adapter.id, status: "absent", detection };

  const manifest = readManifest(ctx.fs, ctx.dataDir);
  const plan = await adapter.plan(ctx, { entry: manifest.entries[adapter.id], force: options.force === true, proactive: options.proactive === true, others: othersOf(manifest, adapter.id) });
  if (plan.blocked !== undefined) return { harness: adapter.id, status: "blocked", detection, plan };
  if (plan.changes.every((change) => change.action === "unchanged")) return { harness: adapter.id, status: "unchanged", detection, plan };
  if (options.dryRun === true) return { harness: adapter.id, status: "planned", detection, plan };

  const entry = await adapter.apply(ctx, plan);
  manifest.entries[adapter.id] = entry;
  // A shared file rewritten by this install: keep the other owners' records in step so their uninstall does not see an "edit".
  for (const other of othersOf(manifest, adapter.id)) {
    for (const file of other.files) {
      const mine = entry.files.find((f) => f.path === file.path);
      if (mine !== undefined) file.afterHash = mine.afterHash;
    }
  }
  writeManifest(ctx.fs, ctx.dataDir, manifest);
  const verify = await adapter.verify(ctx, entry);
  return { harness: adapter.id, status: "installed", detection, plan, entry, verify };
}

/** Removes what the manifest says omt installed; a harness with no entry is left untouched. */
export async function uninstallHarness(adapter: HarnessAdapter, ctx: HarnessContext): Promise<UninstallResult> {
  const manifest = readManifest(ctx.fs, ctx.dataDir);
  const entry = manifest.entries[adapter.id];
  if (entry === undefined) return { harness: adapter.id, status: "not-installed", removed: [], warnings: [] };
  // A file another installed harness still relies on (the shared skill) stays until its last owner is removed.
  const others = othersOf(manifest, adapter.id);
  const shared = entry.files.filter((f) => others.some((o) => o.files.some((g) => g.path === f.path)));
  const mine: ManifestEntry = { ...entry, files: entry.files.filter((f) => !shared.includes(f)) };
  const { removed, warnings } = await adapter.remove(ctx, mine);
  for (const file of shared) removed.push(`Kept ${file.path}: another harness still uses it.`);
  delete manifest.entries[adapter.id];
  writeManifest(ctx.fs, ctx.dataDir, manifest);
  return { harness: adapter.id, status: "removed", removed, warnings };
}
