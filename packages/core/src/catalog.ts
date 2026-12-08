import { mkdirSync } from "node:fs";
import { resolveCatalogPaths, type CatalogOptions, type CatalogPaths } from "./config/config.ts";
import { OmtError } from "./errors.ts";
import { CatalogRepo } from "./store/catalog-repo.ts";
import { Store } from "./store/store.ts";
import { readStatus, type CatalogStatus } from "./status.ts";
import type { SourceAdapter } from "./sources/adapter.ts";
import { DEFAULT_SYNC_CONFIG, SyncEngine, type SyncConfig, type SyncRunOptions } from "./sync/engine.ts";
import type { SyncReport } from "./sync/report.ts";

import { search, type FindQuery, type FindResult } from "./index/search.ts";

export type CapabilityOrigin = "toolkit" | "owned" | "starred" | "external";
export type { FindItem, FindQuery, FindResult } from "./index/search.ts";
export type { CatalogStatus } from "./status.ts";

/**
 * A capability looked up by id. `requestedId` is what was asked; `id` differs when
 * an old id (rename, transfer) resolved through its alias (FR-025). The levels
 * of `omt show` (summary, usage, full) come with TK-011.
 */
export interface ShownCapability {
  requestedId: string;
  id: string;
  name: string;
  kind: string;
  origin: CapabilityOrigin;
  tier: string;
  status: "active" | "gone";
  flags: string[];
  card: unknown;
}

/** Public interface of the catalog (ADR-011). The CLI, MCP and extensions only go through it. */
export interface Catalog {
  readonly paths: CatalogPaths;
  sync(options?: SyncRunOptions): Promise<SyncReport>;
  find(query: FindQuery): Promise<FindResult>;
  show(id: string): Promise<ShownCapability>;
  status(): Promise<CatalogStatus>;
}

export interface CreateCatalogOptions extends CatalogOptions {
  /** Source adapters (the CLI wires GitHub); the core never imports a source package. */
  sources?: readonly SourceAdapter[];
  /** Sync settings, e.g. `forks.countAsOwned`. The config file loader (TK-013) fills this. */
  config?: { forks?: Partial<SyncConfig["forks"]> };
  /** Time source for sync and status; tests move it to cross the daily full reconciliation. */
  clock?: () => Date;
}

export function createCatalog(options: CreateCatalogOptions = {}): Catalog {
  const paths = resolveCatalogPaths(options);
  const syncConfig: SyncConfig = { forks: { ...DEFAULT_SYNC_CONFIG.forks, ...options.config?.forks } };
  const clock = options.clock ?? (() => new Date());

  /** Opens the existing catalog for a read; never creates `index.db`. */
  function openForRead(): Store {
    return Store.open(paths.indexFile, { create: false });
  }

  return {
    paths,
    async sync(runOptions) {
      const sources = options.sources ?? [];
      if (sources.length === 0) {
        throw new OmtError("source_missing", "No source is configured to sync from. Sign in to GitHub with `gh auth login` and run `omt sync` again.", {
          hint: "gh auth login",
        });
      }
      mkdirSync(paths.dataDir, { recursive: true });
      const store = Store.open(paths.indexFile, { create: true });
      try {
        return await new SyncEngine(store, sources, syncConfig, clock).run(runOptions);
      } finally {
        store.close();
      }
    },
    async find(query) {
      const store = openForRead();
      try {
        return search(store.db, query);
      } finally {
        store.close();
      }
    },
    async show(id) {
      const store = openForRead();
      try {
        const found = new CatalogRepo(store).resolveCapability(id);
        if (!found) throw new OmtError("invalid_input", `No capability has the id ${id}. Search with \`omt find\` to get valid ids.`);
        const { repoNodeId: _node, path: _path, cardSha: _sha, ...rest } = found;
        return { requestedId: id, ...rest };
      } finally {
        store.close();
      }
    },
    async status() {
      return readStatus(paths.indexFile, clock());
    },
  };
}
