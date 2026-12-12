import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { acquireSyncLock } from "./sync/lock.ts";
import { resolveCatalogPaths, type CatalogOptions, type CatalogPaths } from "./config/config.ts";
import { DEFAULT_CONFIG, hiddenOrigins, loadConfig, saveConfig, type SourceKey } from "./config/sources.ts";
import { OmtError } from "./errors.ts";
import { CatalogRepo } from "./store/catalog-repo.ts";
import { Store } from "./store/store.ts";
import { readStatus, type CatalogStatus } from "./status.ts";
import type { SourceAdapter } from "./sources/adapter.ts";
import { registeredSources } from "./sources/registry.ts";
import { DEFAULT_SYNC_CONFIG, SyncEngine, type SyncConfig, type SyncRunOptions } from "./sync/engine.ts";
import type { SyncReport } from "./sync/report.ts";

import { FIND_LIMIT_MAX, search, validateFindQuery, type FindQuery, type FindResult } from "./index/search.ts";
import type { Project } from "./project.ts";
import { createPreferenceStore, type PreferenceStore } from "./preferences/store.ts";
import { applyPreferences, loadItemMeta } from "./recommend/rerank.ts";
import { indexVectors, type Embedder } from "./index/vector.ts";
import { show, type ShowLevel, type ShownCapability } from "./show.ts";

export type CapabilityOrigin = "toolkit" | "owned" | "starred" | "external";
export type { FindItem, FindQuery, FindResult } from "./index/search.ts";
export type { CatalogStatus } from "./status.ts";
export type { ShowLevel, ShownCapability, ShowProvenance } from "./show.ts";

/** Per-call context for `find`. */
export interface FindContext {
  /** The working project (`resolveProject`): its preferences apply on top of the global ones. Absent: global only. */
  project?: Project | null;
  /** Precision over recall, for unrequested suggestions (the proactive hook): lexical results must cover the goal's content words in name, summary, topics or notes. Explicit search leaves it off. */
  strict?: boolean;
}

/** Public interface of the catalog (ADR-011). The CLI, MCP and extensions only go through it. */
export interface Catalog {
  readonly paths: CatalogPaths;
  sync(options?: SyncRunOptions): Promise<SyncReport>;
  /** Preferences (block, rule, boost) re-rank the result; without any, it is exactly the plain search (OT-003). */
  find(query: FindQuery, context?: FindContext): Promise<FindResult>;
  /** One capability by id or alias, at `level` (default `summary`); unknown ids throw `capability_not_found` with suggestions. */
  show(id: string, options?: { level?: ShowLevel }): Promise<ShownCapability>;
  status(): Promise<CatalogStatus>;
}

export interface CreateCatalogOptions extends CatalogOptions {
  /** Source adapters (the CLI wires GitHub); the core never imports a source package. Absent: the ones in `registerSource`. */
  sources?: readonly SourceAdapter[];
  /** Settings that override `config.toml` (tests, scripts). Absent fields come from the file, then the defaults. */
  config?: {
    forks?: Partial<SyncConfig["forks"]>;
    toolkits?: readonly string[];
    sources?: Partial<Record<SourceKey, boolean>>;
    index?: { vectors?: boolean };
  };
  /**
   * Embedder for hybrid `find` (tests, scripts). Absent: `@oh-my-tools/embeddings` with the model in
   * `<data_dir>/models`, when both are there. `null`: lexical only.
   */
  embedder?: Embedder | null;
  /** Loads the optional embeddings package; tests make it fail (OT-006). */
  loadEmbeddings?: () => Promise<unknown>;
  /**
   * Preferences applied by `find`. Absent: `<data_dir>/preferences.toml` (and the project's file) are read on every call.
   * The MCP server passes its own store, so session preferences apply too.
   */
  preferences?: PreferenceStore;
  /** Time source for sync and status; tests move it to cross the daily full reconciliation. */
  clock?: () => Date;
  /** Waits out a rate limit during sync (AC-028); tests pass a fake clock. */
  sleep?: (ms: number) => Promise<void>;
}

/** Folder in the data dir where `omt init` puts the embeddings model (OT-012). */
export const MODELS_DIR = "models";

const EMBEDDINGS_PACKAGE = "@oh-my-tools/embeddings";

/** Dynamic import of the optional package (OT-006); a variable keeps it out of the core's static graph. */
function importEmbeddings(): Promise<unknown> {
  return import(EMBEDDINGS_PACKAGE);
}

interface EmbeddingsModule {
  createEmbedder(name: undefined, options: { modelsDir: string }): Promise<Embedder | null>;
}

function isEmbeddingsModule(value: unknown): value is EmbeddingsModule {
  return typeof value === "object" && value !== null && typeof (value as { createEmbedder?: unknown }).createEmbedder === "function";
}

/** The package's default model, or null when the package or the model is missing or fails to load. */
async function loadDefaultEmbedder(load: () => Promise<unknown>, modelsDir: string): Promise<Embedder | null> {
  try {
    const module = await load();
    return isEmbeddingsModule(module) ? await module.createEmbedder(undefined, { modelsDir }) : null;
  } catch {
    return null;
  }
}

/** Brings the vectors up to date and embeds the goal; undefined (lexical) if the embedder fails. */
async function embedGoal(store: Store, embedder: Embedder, goal: string): Promise<{ model: string; vector: Float32Array } | undefined> {
  try {
    await indexVectors(store.db, embedder);
    const [vector] = await embedder.embed([goal], "query");
    return vector === undefined ? undefined : { model: embedder.model, vector };
  } catch {
    return undefined;
  }
}

/** Lock file in the data dir that keeps a second `sync` out (plan: PID and start time, stale after 30 min). */
export const SYNC_LOCK_FILE = "sync.lock";

/**
 * Pins each configured toolkit to its node id and follows renames: the name in the configuration becomes the
 * repository's current one (FD-011). Returns whether anything changed.
 */
function resolveToolkits(catalog: CatalogRepo, sources: readonly SourceAdapter[], config: SyncConfig): boolean {
  const ids = config.toolkitIds ?? {};
  let changed = false;
  config.toolkits = config.toolkits.map((name) => {
    const key = name.toLowerCase();
    let nodeId = ids[key] ?? null;
    if (nodeId === null) nodeId = sources.map((source) => catalog.findNodeId(source.id, name)).find((found) => found !== null) ?? null;
    if (nodeId === null) return name;
    const current = catalog.getRepository(nodeId);
    const fullName = current !== null && current.status === "active" ? current.fullName : name;
    if (ids[key] !== nodeId || fullName.toLowerCase() !== key) {
      delete ids[key];
      ids[fullName.toLowerCase()] = nodeId;
      changed = true;
    }
    return fullName;
  });
  config.toolkitIds = ids;
  return changed;
}

/** Rewrites only the toolkit fields of `config.toml`, from the file as it is now. */
function persistToolkits(configFile: string, config: SyncConfig): void {
  const current = loadConfig(configFile);
  if (current === null) return;
  const { toolkitIds: _previous, ...rest } = current;
  saveConfig(configFile, { ...rest, toolkits: [...config.toolkits], ...(Object.keys(config.toolkitIds ?? {}).length === 0 ? {} : { toolkitIds: { ...config.toolkitIds } }) });
}

export function createCatalog(options: CreateCatalogOptions = {}): Catalog {
  const paths = resolveCatalogPaths(options);
  // `config.toml` written by `omt init` / `omt config` (TK-013); none yet means the recommended defaults.
  const file = loadConfig(paths.configFile) ?? DEFAULT_CONFIG;
  const syncConfig: SyncConfig = {
    forks: { ...DEFAULT_SYNC_CONFIG.forks, ...file.forks, ...options.config?.forks },
    toolkits: [...(options.config?.toolkits ?? file.toolkits)],
    toolkitIds: options.config?.toolkits === undefined ? { ...file.toolkitIds } : {},
  };
  // A source turned off is hidden from `find`, never deleted (FR-007, AC-004).
  const hidden = hiddenOrigins({ ...file, sources: { ...file.sources, ...options.config?.sources } });
  const clock = options.clock ?? (() => new Date());
  // Vectors are on unless turned off; without the package or the model, `find` stays lexical (AC-017).
  const vectors = options.config?.index?.vectors ?? file.index?.vectors ?? true;
  let embedder: Promise<Embedder | null> | undefined;
  function resolveEmbedder(): Promise<Embedder | null> {
    if (!vectors) return Promise.resolve(null);
    if (options.embedder !== undefined) return Promise.resolve(options.embedder);
    embedder ??= loadDefaultEmbedder(options.loadEmbeddings ?? importEmbeddings, join(paths.dataDir, MODELS_DIR));
    return embedder;
  }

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
          try {
            return await new SyncEngine(store, sources, { config: syncConfig, clock, dataDir: paths.dataDir, ...(options.sleep === undefined ? {} : { sleep: options.sleep }) }).run(runOptions);
          } finally {
            // Also after a stopped or failed run: what T1 already saw is enough to pin the toolkit.
            if (resolveToolkits(new CatalogRepo(store), sources, syncConfig) && options.config?.toolkits === undefined) persistToolkits(paths.configFile, syncConfig);
          }
        } finally {
          store.close();
        }
      } finally {
        lock.release();
      }
    },
    async find(query, context = {}) {
      const store = openForRead();
      try {
        const { goal, limit } = validateFindQuery(query);
        const project = context.project === undefined ? null : context.project;
        const effective = (options.preferences ?? createPreferenceStore({ dataDir: paths.dataDir, project })).resolveEffective(
          context.project === undefined ? {} : { project },
        );
        const model = await resolveEmbedder();
        const vector = model === null ? undefined : await embedGoal(store, model, goal);
        const searchOptions = { hide: hidden, ...(vector === undefined ? {} : { vector }), ...(context.strict === true ? { strict: true } : {}) };
        if (effective.preferences.length === 0) return search(store.db, query, searchOptions);
        // Filters can remove results, so rank the widest list first and cut to the limit after (FR-008).
        const wide = search(store.db, { ...query, limit: FIND_LIMIT_MAX }, searchOptions);
        const meta = loadItemMeta(store.db, wide.items.map((item) => item.id));
        return { mode: wide.mode, items: applyPreferences(wide.items, effective, meta).slice(0, limit) };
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
