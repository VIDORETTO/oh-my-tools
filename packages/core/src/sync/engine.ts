import { isOmtError } from "../errors.ts";
import type { ChangeHint, SourceAdapter } from "../sources/adapter.ts";
import { CatalogRepo, type RateSnapshot } from "../store/catalog-repo.ts";
import type { Store } from "../store/store.ts";
import { compareHint, isFullReconcileDue } from "./detect.ts";
import { reconcileIncremental } from "./incremental.ts";
import { reconcileAll, type ForkPolicy } from "./reconcile.ts";
import { SyncReportBuilder, type SyncMode, type SyncReport } from "./report.ts";

export interface SyncConfig {
  forks: { countAsOwned: ForkPolicy };
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = { forks: { countAsOwned: "when_ahead" } };

export interface SyncRunOptions {
  /** Force the full reconciliation even when L0 sees no divergence (AC-032). */
  full?: boolean;
}

interface SourceOutcome {
  mode: SyncMode;
  owned: number;
  starred: number;
  repositories: number;
  gone: number;
}

/**
 * Composition point of the sync levels (ADR-004): L0 detection, then nothing,
 * the incremental L1 or the full reconciliation. T2 (TK-009), lock and budget
 * (TK-010) plug in here with short hooks.
 */
export class SyncEngine {
  private readonly store: Store;
  private readonly sources: readonly SourceAdapter[];
  private readonly config: SyncConfig;
  private readonly clock: () => Date;

  constructor(store: Store, sources: readonly SourceAdapter[], config: SyncConfig = DEFAULT_SYNC_CONFIG, clock: () => Date = () => new Date()) {
    this.store = store;
    this.sources = sources;
    this.config = config;
    this.clock = clock;
  }

  async run(options: SyncRunOptions = {}): Promise<SyncReport> {
    const catalog = new CatalogRepo(this.store);
    const report = new SyncReportBuilder();
    const configKey = JSON.stringify(this.config);
    for (const source of this.sources) {
      const before = source.usage();
      const now = this.clock();
      let outcome: SourceOutcome;
      let hint: ChangeHint;
      try {
        const state = catalog.getSyncState(source.id);
        hint = await source.detect();
        const reconcile = { forkPolicy: this.config.forks.countAsOwned, now: now.toISOString() };
        const full = (): Promise<SourceOutcome> =>
          reconcileAll(source, catalog, reconcile).then((r) => ({ mode: "full", owned: r.owned, starred: r.starred, repositories: r.repositories, gone: catalog.markGone(source.id, r.seen) }));

        if (options.full === true || state === null || state.configKey !== configKey || isFullReconcileDue(state.lastFull, now)) {
          outcome = await full();
        } else {
          const detection = compareHint(state.hint, hint);
          if (!detection.changed) {
            outcome = { mode: "none", owned: 0, starred: 0, repositories: 0, gone: 0 };
          } else {
            const incremental = await reconcileIncremental(source, catalog, detection, reconcile);
            const counts = catalog.countRelations(source.id);
            // A removed star, a deleted or transferred repository: the totals no longer add up (AC-022).
            outcome =
              counts.owned !== hint.ownedTotal || counts.starred !== hint.starredTotal
                ? await full()
                : { mode: "incremental", ...incremental, gone: 0 };
          }
        }
      } catch (error) {
        catalog.recordError({
          source: source.id,
          at: now.toISOString(),
          code: isOmtError(error) ? error.code : "source_failed",
          message: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
      const after = source.usage();
      const usage = { apiCalls: after.apiCalls - before.apiCalls, graphqlCost: after.graphqlCost - before.graphqlCost };
      const rate: RateSnapshot = after.rate ? { ...after.rate } : { remaining: null, limit: null, resetAt: null };
      catalog.recordRun(source.id, {
        counts: { owned: outcome.owned, starred: outcome.starred, ...usage },
        rate,
        hint,
        configKey,
        full: outcome.mode === "full",
        now: now.toISOString(),
      });
      report.addSource({ sourceId: source.id, mode: outcome.mode, owned: outcome.owned, starred: outcome.starred, gone: outcome.gone, ...usage }, outcome.repositories);
    }
    return report.finish(catalog.countCapabilities());
  }
}
