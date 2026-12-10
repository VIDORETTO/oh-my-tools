import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { acquireSyncLock } from "./sync/lock.ts";
import { resolveCatalogPaths, type CatalogOptions, type CatalogPaths } from "./config/config.ts";
import { DEFAULT_CONFIG, hiddenOrigins, loadConfig, type SourceKey } from "./config/sources.ts";
import { OmtError } from "./errors.ts";
import { CatalogRepo } from "./store/catalog-repo.ts";
import { Store } from "./store/store.ts";
import { readStatus, type CatalogStatus } from "./status.ts";
import type { SourceAdapter } from "./sources/adapter.ts";
import { registeredSources } from "./sources/registry.ts";
import { DEFAULT_SYNC_CONFIG, SyncEngine, type SyncConfig, type SyncRunOptions } from "./sync/engine.ts";
import type { SyncReport } from "./sync/report.ts";

import { search, type FindQuery, type FindResult } from "./index/search.ts";
import { show, type ShowLevel, type ShownCapability } from "./show.ts";

export type CapabilityOrigin = "toolkit" | "owned" | "starred" | "external";
export type { FindItem, FindQuery, FindResult } from "./index/search.ts";
export type { CatalogStatus } from "./status.ts";
export type { ShowLevel, ShownCapability, ShowProvenance } from "./show.ts";

/** Public interface of the catalog (ADR-011). The CLI, MCP and extensions only go through it. */
export interface Catalog {
  readonly paths: CatalogPaths;
  sync(options?: SyncRunOptions): Promise<SyncReport>;
  find(query: FindQuery): Promise<FindResult>;
  /** One capability by id or alias, at `level` (default `summary`); unknown ids throw `capability_not_found` with suggestions. */
  show(id: string, options?: { level?: ShowLevel }): Promise<ShownCapability>;
  status(): Promise<CatalogStatus>;
}

export interface CreateCatalogOptions extends CatalogOptions {
  /** Source adapters (the CLI wires GitHub); the core never imports a source package. Absent: the ones in `registerSource`. */
  sources?: readonly SourceAdapter[];
  /** Settings that override `config.toml` (tests, scripts). Absent fields come from the file, then the defaults. */
  config?: { forks?: Partial<SyncConfig["forks"]>; toolkits?: readonly string[]; sources?: Partial<Record<SourceKey, boolean>> };
  /** Time source for sync and status; tests move it to cross the daily full reconciliation. */
  clock?: () => Date;
  /** Waits out a rate limit during sync (AC-028); tests pass a fake clock. */
  sleep?: (ms: number) => Promise<void>;
}

/** Lock file in the data dir that keeps a second `sync` out (plan: PID and start time, stale after 30 min). */
export const SYNC_LOCK_FILE = "sync.lock";

export function createCatalog(options: CreateCatalogOptions = {}): Catalog {
  const paths = resolveCatalogPaths(options);
  // `config.toml` written by `omt init` / `omt config` (TK-013); none yet means the recommended defaults.
  const file = loadConfig(paths.configFile) ?? DEFAULT_CONFIG;
  const syncConfig: SyncConfig = {
    forks: { ...DEFAULT_SYNC_CONFIG.forks, ...file.forks, ...options.config?.forks },
    toolkits: [...(options.config?.toolkits ?? file.toolkits)],
  };
  // A source turned off is hidden from `find`, never deleted (FR-007, AC-004).
  const hidden = hiddenOrigins({ ...file, sources: { ...file.sources, ...options.config?.sources } });
  const clock = options.clock ?? (() => new Date());

  /** Opens the existing catalog for a read; never creates `index.db`. */
  function openForRead(): Store {
    return Store.open(paths.indexFile, { create: false });
  }

  return {
    paths,
    async sync(runOptions) {
      const sources = options.sources ?? registeredSources();
      if (sources.length === 0) {
        throw new OmtError("source_missing", "No source is configured to sync from. Sign in to GitHub with `gh auth login` and run `omt sync` again.", {
          hint: "gh auth login",
        });
      }
      mkdirSync(paths.dataDir, { recursive: true });
      // One sync per catalog (FR-012, AC-029), taken before index.db opens so migrations never race.
      const lock = acquireSyncLock(join(paths.dataDir, SYNC_LOCK_FILE), { now: clock });
      try {
        const store = Store.open(paths.indexFile, { create: true });
        try {
          return await new SyncEngine(store, sources, { config: syncConfig, clock, ...(options.sleep === undefined ? {} : { sleep: options.sleep }) }).run(runOptions);
        } finally {
          store.close();
        }
      } finally {
        lock.release();
      }
    },
    async find(query) {
      const store = openForRead();
      try {
        return search(store.db, query, { hide: hidden });
      } finally {
        store.close();
      }
    },
    async show(id, showOptions) {
      const store = openForRead();
      try {
        return show(new CatalogRepo(store), id, showOptions?.level ?? "summary");
      } finally {
        store.close();
      }
    },
    async status() {
      return readStatus(paths.indexFile, clock());
    },
  };
}
