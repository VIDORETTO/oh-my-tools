/** How a source was synced: L0 only, incremental L1, or full reconciliation. */
export type SyncMode = "none" | "incremental" | "full";

/** Result of one `catalog.sync()` (AC-011, AC-020). Calls and cost come from the source's own counter (OT-003). */
export interface SyncReport {
  durationMs: number;
  /** `false` when L0 found nothing new on any source (AC-020). */
  changed: boolean;
  /** The heaviest mode any source ran in. */
  mode: SyncMode;
  /** Repositories written in this run. */
  repositories: number;
  /** Repositories that became `gone` in this run. */
  gone: number;
  /** Active capabilities in the catalog after the run. */
  capabilities: number;
  apiCalls: number;
  /** Sum of GraphQL `rateLimit.cost`. */
  graphqlCost: number;
  bySource: { sourceId: string; mode: SyncMode; owned: number; starred: number; gone: number; apiCalls: number; graphqlCost: number }[];
}

const MODE_WEIGHT: Record<SyncMode, number> = { none: 0, incremental: 1, full: 2 };

export class SyncReportBuilder {
  private readonly started = performance.now();
  private readonly sources: SyncReport["bySource"] = [];
  private repositories = 0;

  addSource(entry: SyncReport["bySource"][number], repositories: number): void {
    this.sources.push(entry);
    this.repositories += repositories;
  }

  finish(capabilities: number): SyncReport {
    const mode = this.sources.reduce<SyncMode>((heaviest, s) => (MODE_WEIGHT[s.mode] > MODE_WEIGHT[heaviest] ? s.mode : heaviest), "none");
    const gone = this.sources.reduce((sum, s) => sum + s.gone, 0);
    return {
      durationMs: Math.round(performance.now() - this.started),
      changed: this.repositories > 0 || gone > 0,
      mode,
      repositories: this.repositories,
      gone,
      capabilities,
      apiCalls: this.sources.reduce((sum, s) => sum + s.apiCalls, 0),
      graphqlCost: this.sources.reduce((sum, s) => sum + s.graphqlCost, 0),
      bySource: this.sources,
    };
  }
}
