import { join } from "node:path";
import { acquireSyncLock, appendAudit, isOmtError, SYNC_LOCK_FILE } from "@oh-my-tools/core";

/** Lazy sync: the catalog is refreshed in the background when the last sync is older than this. */
export const LAZY_SYNC_AFTER_MS = 24 * 60 * 60 * 1000;

export type SyncStart = "started" | "already running";

/** Starts a sync without waiting for it (FR-014, AC-016, AC-017). */
export interface BackgroundSync {
  start(reason: "lazy" | "requested"): SyncStart;
  /** Starts a sync when the last one is older than 24 h; a catalog never synced is left to `omt init`. */
  startIfStale(lastSync: string | null): SyncStart | "fresh";
}

export interface BackgroundSyncOptions {
  dataDir: string;
  /** One whole sync (credentials, sources, `catalog.sync()`); its own lock keeps two syncs from overlapping. */
  run: () => Promise<unknown>;
  clock?: () => Date;
  /** Where failures are told; stderr by default (stdout is the protocol, OT-001). */
  onError?: (message: string) => void;
}

/** Nothing here ever writes to stdout. */
export function createBackgroundSync(options: BackgroundSyncOptions): BackgroundSync {
  const clock = options.clock ?? (() => new Date());
  const onError = options.onError ?? ((message: string) => process.stderr.write(`omt mcp: ${message}\n`));
  let running = false;

  /** True when another process (or this one) holds the sync lock. */
  function lockBusy(): boolean {
    try {
      acquireSyncLock(join(options.dataDir, SYNC_LOCK_FILE), { now: clock }).release();
      return false;
    } catch (error) {
      if (isOmtError(error) && error.code === "sync_in_progress") return true;
      throw error;
    }
  }

  /** A finished sync is audited by the sync engine itself; only a failure that never got that far is written here. */
  function auditFailure(details: Record<string, unknown>): void {
    try {
      appendAudit(options.dataDir, { action: "sync.failed", summary: "Background sync failed", details }, { clock });
    } catch (error) {
      onError(`could not write the audit log: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const sync: BackgroundSync = {
    start(reason) {
      if (running) return "already running";
      try {
        if (lockBusy()) return "already running";
      } catch (error) {
        onError(`sync not started: ${error instanceof Error ? error.message : String(error)}`);
        return "already running";
      }
      running = true;
      void Promise.resolve()
        .then(() => options.run())
        .then(
          () => undefined,
          (error: unknown) => {
            // Another process taking the lock in between is not a failure: it is already syncing.
            if (isOmtError(error) && error.code === "sync_in_progress") return;
            const message = error instanceof Error ? error.message : String(error);
            auditFailure({ reason, error: message });
            onError(`background sync failed: ${message}`);
          },
        )
        .finally(() => {
          running = false;
        });
      return "started";
    },
    startIfStale(lastSync) {
      if (lastSync === null) return "fresh";
      const age = clock().getTime() - Date.parse(lastSync);
      return age > LAZY_SYNC_AFTER_MS ? sync.start("lazy") : "fresh";
    },
  };
  return sync;
}
