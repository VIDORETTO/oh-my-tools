import { appendAudit } from "../audit/audit.ts";
import { isOmtError } from "../errors.ts";
import type { ChangeHint, RepoRelation, SourceAdapter } from "../sources/adapter.ts";
import { CatalogRepo, type RateSnapshot, type ReconcileProgress, type StoredSyncState } from "../store/catalog-repo.ts";
import type { Store } from "../store/store.ts";
import { pendingWork } from "../status.ts";
import { BudgetedSource, isSyncStop, type SyncBudget, type SyncStop } from "./budget.ts";
import { compareHint, isFullReconcileDue } from "./detect.ts";
import { reconcileIncremental } from "./incremental.ts";
import { reconcileAll, startProgress, type ForkPolicy, type ReconcileOptions } from "./reconcile.ts";
import { SyncReportBuilder, type SyncMode, type SyncReport } from "./report.ts";
import { extractT2 } from "./t2.ts";

export interface SyncConfig {
  forks: { countAsOwned: ForkPolicy };
  /** `owner/name` of zero, one or more toolkit repositories (FR-004); none is built in. */
  toolkits: string[];
  /** Node id of each toolkit already resolved, keyed by lower-cased name; those match by id, so a rename keeps them (FD-011). */
  toolkitIds?: Record<string, string>;
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = { forks: { countAsOwned: "when_ahead" }, toolkits: [] };

export interface SyncRunOptions {
  /** Force the full reconciliation even when L0 sees no divergence (AC-032). */
  full?: boolean;
  /** Most this run may spend per source; defaults to `DEFAULT_SYNC_BUDGET`. */
  budget?: SyncBudget;
}

export interface SyncEngineOptions {
  config?: SyncConfig;
  clock?: () => Date;
  /** Waits out a rate limit; tests pass a fake clock. */
  sleep?: (ms: number) => Promise<void>;
  /** Where logs/audit.jsonl lives; no audit line is written without it. */
  dataDir?: string;
}

interface SourceOutcome {
  mode: SyncMode;
  owned: number;
  starred: number;
  repositories: number;
  gone: number;
}

const ALL_RELATIONS: RepoRelation[] = ["owned", "starred"];

/** What a pass stopped inside L1 wrote so far, from its saved progress. */
function stoppedOutcome(progress: ReconcileProgress | null): SourceOutcome {
  if (progress === null) return { mode: "none", owned: 0, starred: 0, repositories: 0, gone: 0 };
  const repositories = new Set([...progress.owned, ...progress.starred]).size;
  return { mode: progress.mode, owned: progress.owned.length, starred: progress.starred.length, repositories, gone: 0 };
}

/**
 * Composition point of the sync levels (ADR-004): per source L0
 * detection, nothing, the incremental L1 or the full reconciliation (resuming a
 * stopped pass first), then T2 (L2/L3) for the toolkit and owned repositories.
 * Every source call goes through the budget (FR-012).
 */
export class SyncEngine {
  private readonly store: Store;
  private readonly sources: readonly SourceAdapter[];
  private readonly config: SyncConfig;
  private readonly clock: () => Date;
  private readonly options: SyncEngineOptions;

  constructor(store: Store, sources: readonly SourceAdapter[], options: SyncEngineOptions = {}) {
    this.store = store;
    this.sources = sources;
    this.config = options.config ?? DEFAULT_SYNC_CONFIG;
    this.clock = options.clock ?? (() => new Date());
    this.options = options;
  }

  /** Runs one sync. The caller holds `sync.lock` (see `catalog.sync()`): it is taken before `index.db` opens. */
  async run(options: SyncRunOptions = {}): Promise<SyncReport> {
    const catalog = new CatalogRepo(this.store);
    const report = new SyncReportBuilder();
    const configKey = JSON.stringify({ forks: this.config.forks, toolkits: this.config.toolkits });
    for (const raw of this.sources) {
      const source = new BudgetedSource(raw, {
        ...(options.budget === undefined ? {} : { budget: options.budget }),
        ...(this.options.sleep === undefined ? {} : { sleep: this.options.sleep }),
        now: this.clock,
      });
      const before = raw.usage();
      const now = this.clock();
      const reconcile: ReconcileOptions = {
        forkPolicy: this.config.forks.countAsOwned,
        now: now.toISOString(),
        toolkits: new Set(this.config.toolkits.map((name) => name.trim().toLowerCase()).filter((name) => this.config.toolkitIds?.[name] === undefined)),
        toolkitNodeIds: new Set(Object.values(this.config.toolkitIds ?? {})),
      };
      let outcome: SourceOutcome | null = null;
      let hint: ChangeHint | null = null;
      let stop: SyncStop | null = null;
      try {
        const state = catalog.getSyncState(source.id);
        hint = await source.detect();
        outcome = await this.reconcile(source, catalog, state, hint, configKey, reconcile, options);
        // L2/L3: T2 for toolkit and owned repositories whose head moved; also resumes an interrupted run.
        await extractT2(source, catalog, { now: now.toISOString() });
      } catch (error) {
        if (!isSyncStop(error)) {
          catalog.recordError({
            source: source.id,
            at: now.toISOString(),
            code: isOmtError(error) ? error.code : "source_failed",
            message: error instanceof Error ? error.message : String(error),
          });
          throw error;
        }
        stop = error;
      }
      const after = raw.usage();
      const usage = { apiCalls: after.apiCalls - before.apiCalls, graphqlCost: after.graphqlCost - before.graphqlCost };
      const rate: RateSnapshot = after.rate ? { ...after.rate } : { remaining: null, limit: null, resetAt: null };
      // A run stopped inside L1 keeps the previous hint, so the next run resumes the pass; stopped in T2, L1 is done.
      if (outcome !== null && hint !== null) {
        catalog.recordRun(source.id, { counts: { owned: outcome.owned, starred: outcome.starred, ...usage }, rate, hint, configKey, full: outcome.mode === "full", now: now.toISOString() });
      }
      const ran = outcome ?? stoppedOutcome(catalog.getSyncState(source.id)?.progress ?? null);
      report.addSource({ sourceId: source.id, mode: ran.mode, owned: ran.owned, starred: ran.starred, gone: ran.gone, ...usage }, ran.repositories);
      report.addWaits(source.waits);
      if (stop !== null) report.stop({ sourceId: source.id, reason: stop.reason, message: stop.message, resumeAfter: stop.resumeAfter });
    }
    const finished = report.finish(catalog.countCapabilities(), pendingWork(catalog, this.clock()));
    this.audit(finished);
    return finished;
  }

  /** One audit line per sync (FR-012); a log that cannot be written never fails the sync. */
  private audit(report: SyncReport): void {
    if (this.options.dataDir === undefined) return;
    const outcome = report.stopped === null ? (report.complete ? "complete" : "incomplete") : "stopped";
    try {
      appendAudit(
        this.options.dataDir,
        { action: "sync", summary: `sync ${outcome}: ${report.repositories} repositories, ${report.capabilities} capabilities`, details: { mode: report.mode, repositories: report.repositories, gone: report.gone, capabilities: report.capabilities, apiCalls: report.apiCalls, durationMs: report.durationMs, ...(report.stopped === null ? {} : { stopReason: report.stopped.reason }) } },
        { clock: this.clock },
      );
    } catch {
      // best effort
    }
  }

  /** L1: resumes a stopped pass, or picks nothing, incremental or full from L0 (ADR-004). */
  private async reconcile(
    source: SourceAdapter,
    catalog: CatalogRepo,
    state: StoredSyncState | null,
    hint: ChangeHint,
    configKey: string,
    reconcile: ReconcileOptions,
    options: SyncRunOptions,
  ): Promise<SourceOutcome> {
    const full = async (progress: ReconcileProgress): Promise<SourceOutcome> => {
      const resumed = progress.owned.length > 0 || progress.starred.length > 0 || progress.cursor !== null || progress.finished;
      catalog.saveProgress(source.id, progress);
      const result = await reconcileAll(source, catalog, reconcile, progress);
      if (resumed) {
        // Repositories pushed or starred while the pass was stopped moved above its cursor: page the top again.
        const top = await reconcileIncremental(source, catalog, startProgress("incremental", ALL_RELATIONS, configKey, reconcile.now), reconcile, false);
        for (const nodeId of top.written) result.seen.add(nodeId);
      }
      return { mode: "full", owned: result.owned, starred: result.starred, repositories: result.seen.size, gone: catalog.markGone(source.id, result.seen) };
    };
    const newFull = (): Promise<SourceOutcome> => full(startProgress("full", ALL_RELATIONS, configKey, reconcile.now));

    const saved = state?.progress ?? null;
    const progress = saved !== null && saved.configKey === configKey && !(options.full === true && saved.mode !== "full") ? saved : null;
    if (progress?.mode === "full") return full(progress);

    const lastRunConfig = state?.configKey ?? null;
    if (progress === null && (options.full === true || state === null || state.hint === null || lastRunConfig !== configKey || isFullReconcileDue(state.lastFull, this.clock()))) {
      return newFull();
    }
    let incrementalProgress = progress;
    if (incrementalProgress === null) {
      const detection = compareHint(state!.hint, hint);
      if (!detection.changed) return { mode: "none", owned: 0, starred: 0, repositories: 0, gone: 0 };
      const relations = ALL_RELATIONS.filter((relation) => detection[relation]);
      incrementalProgress = startProgress("incremental", relations, configKey, reconcile.now);
      catalog.saveProgress(source.id, incrementalProgress);
    }
    const incremental = await reconcileIncremental(source, catalog, incrementalProgress, reconcile);
    const counts = catalog.countRelations(source.id);
    // A removed star, a deleted or transferred repository: the totals no longer add up (AC-022).
    if (counts.owned !== hint.ownedTotal || counts.starred !== hint.starredTotal) return newFull();
    return { mode: "incremental", owned: incremental.owned, starred: incremental.starred, repositories: incremental.repositories, gone: 0 };
  }
}
