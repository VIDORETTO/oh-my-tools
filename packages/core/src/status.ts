import { existsSync } from "node:fs";
import type { CapabilityOrigin } from "./catalog.ts";
import { CatalogRepo, type RateSnapshot, type SyncError } from "./store/catalog-repo.ts";
import { Store } from "./store/store.ts";
import { isFullReconcileDue } from "./sync/detect.ts";
import { T2_VERSION } from "./sync/t2.ts";

/**
 * Work the next `omt sync` will do (FR-011, FR-012). Plain text in JSON, typed here
 * so callers branch on a known shape.
 */
export type PendingWork =
  | "initial sync"
  | "full reconciliation due"
  | `resume ${"full" | "incremental"} reconciliation of ${"owned" | "starred"} repositories`
  | `finish ${"full" | "incremental"} reconciliation`
  | `T2 extraction of ${number} repositories`;

/** Pending work of the catalog: unfinished L1 passes, T2 behind the head commit, a due full reconciliation. */
export function pendingWork(repo: CatalogRepo, now: Date): PendingWork[] {
  const states = repo.listSyncStates();
  if (states.every((s) => s.lastRun === null) && states.every((s) => s.progress === null)) return ["initial sync"];
  const pending: PendingWork[] = [];
  for (const state of states) {
    const progress = state.progress;
    if (progress !== null) pending.push(progress.finished ? `finish ${progress.mode} reconciliation` : `resume ${progress.mode} reconciliation of ${progress.relation} repositories`);
  }
  if (states.every((s) => s.lastRun === null)) pending.push("initial sync");
  else if (states.some((s) => s.progress?.mode !== "full" && isFullReconcileDue(s.lastFull, now))) pending.push("full reconciliation due");
  const t2 = states.reduce((sum, s) => sum + repo.listT2Pending(s.sourceId, T2_VERSION).length, 0);
  if (t2 > 0) pending.push(`T2 extraction of ${t2} repositories`);
  return pending;
}

/** `catalog.status()` and `omt status --json` (FR-011, AC-031). */
export interface CatalogStatus {
  /** Most recent finished sync of any source; `null` before the first one. */
  lastSync: string | null;
  lastFullSync: string | null;
  /** Work the next `omt sync` will do, e.g. `initial sync`, `full reconciliation due`. */
  pending: PendingWork[];
  /** Most recent sync errors, newest first. */
  errors: SyncError[];
  /** API quota left as last reported by the source. */
  rate: RateSnapshot;
  counts: {
    /** Capabilities of active repositories. */
    active: number;
    /** Repositories no longer reachable or starred; kept for history. */
    gone: number;
    byOrigin: Record<CapabilityOrigin, number>;
    byTier: Record<string, number>;
  };
  sources: { sourceId: string; lastSync: string | null; lastFullSync: string | null; rate: RateSnapshot }[];
}

function emptyStatus(): CatalogStatus {
  return {
    lastSync: null,
    lastFullSync: null,
    pending: ["initial sync"],
    errors: [],
    rate: { remaining: null, limit: null, resetAt: null },
    counts: { active: 0, gone: 0, byOrigin: { toolkit: 0, owned: 0, starred: 0, external: 0 }, byTier: {} },
    sources: [],
  };
}

const latest = (values: (string | null)[]): string | null => values.filter((v): v is string => v !== null).sort().at(-1) ?? null;

/** Reads the status from the catalog file; works before the first sync (AC-031: any state). */
export function readStatus(indexFile: string, now: Date): CatalogStatus {
  if (!existsSync(indexFile)) return emptyStatus();
  const store = Store.open(indexFile, { create: false });
  try {
    const repo = new CatalogRepo(store);
    const states = repo.listSyncStates();
    const status = emptyStatus();
    status.sources = states.map((s) => ({ sourceId: s.sourceId, lastSync: s.lastRun, lastFullSync: s.lastFull, rate: s.rate }));
    status.lastSync = latest(states.map((s) => s.lastRun));
    status.lastFullSync = latest(states.map((s) => s.lastFull));
    status.errors = states
      .flatMap((s) => s.errors)
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
      .slice(0, 10);
    status.rate = states.find((s) => s.rate.remaining !== null)?.rate ?? status.rate;
    status.pending = pendingWork(repo, now);

    const rows = store.db
      .prepare(
        `SELECT c.origin, c.tier, r.status, COUNT(*) AS n
           FROM capabilities c JOIN repositories r ON r.node_id = c.repo_node_id
          GROUP BY c.origin, c.tier, r.status`,
      )
      .all() as { origin: CapabilityOrigin; tier: string; status: string; n: number }[];
    for (const row of rows) {
      if (row.status !== "active") continue;
      status.counts.active += row.n;
      status.counts.byOrigin[row.origin] += row.n;
      status.counts.byTier[row.tier] = (status.counts.byTier[row.tier] ?? 0) + row.n;
    }
    const gone = store.db.prepare("SELECT COUNT(*) AS n FROM repositories WHERE status = 'gone'").get() as { n: number };
    status.counts.gone = gone.n;
    return status;
  } finally {
    store.close();
  }
}
