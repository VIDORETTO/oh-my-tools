import { isOmtError } from "../errors.ts";
import type { ChangeHint, FileContent, FileRequest, RepoPage, RepoRef, RepoRelation, SourceAdapter, SourceRepo, SourceUsage, TreeResult } from "../sources/adapter.ts";

/** Most one run may spend on a source (plan: 300 GraphQL points and 200 REST calls, to calibrate). */
export interface SyncBudget {
  /** HTTP requests of any kind. */
  apiCalls?: number;
  /** Sum of GraphQL `rateLimit.cost`. */
  graphqlPoints?: number;
  /** REST requests (tree listings, fork comparisons). */
  restCalls?: number;
}

export const DEFAULT_SYNC_BUDGET: Readonly<Required<SyncBudget>> = { apiCalls: Number.POSITIVE_INFINITY, graphqlPoints: 300, restCalls: 200 };

/** A rate-limit wait longer than this stops the run instead (pending work is kept for the next run). */
export const MAX_RATE_WAIT_MS = 60_000;
/** Waits for the same call before giving up on it. */
const MAX_WAITS_PER_CALL = 3;

export type StopReason = "budget" | "rate_limit";

/** Thrown by `BudgetedSource` to stop the run cleanly; the engine turns it into pending work. */
export class SyncStop extends Error {
  readonly reason: StopReason;
  /** When the source quota resets, if known (rate limit). */
  readonly resumeAfter: string | null;

  constructor(reason: StopReason, message: string, resumeAfter: string | null = null) {
    super(message);
    this.name = "SyncStop";
    this.reason = reason;
    this.resumeAfter = resumeAfter;
  }
}

export function isSyncStop(value: unknown): value is SyncStop {
  return value instanceof SyncStop;
}

/** A wait the run made because the source asked for it (AC-028: the report records it). */
export interface RateWait {
  operation: string;
  waitedMs: number;
}

export interface BudgetOptions {
  budget?: SyncBudget;
  /** Waits `ms`; tests pass a fake clock. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  maxWaitMs?: number;
}

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The source as the engine sees it: every call is checked against the budget
 * before it leaves, and a rate limit is waited out (up to `maxWaitMs`) and the
 * same call made again. What cannot fit stops the run with `SyncStop`.
 */
export class BudgetedSource implements SourceAdapter {
  readonly id: string;
  readonly waits: RateWait[] = [];
  private readonly inner: SourceAdapter;
  private readonly budget: Required<SyncBudget>;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => Date;
  private readonly maxWaitMs: number;
  private readonly start: SourceUsage;
  private restCalls = 0;

  constructor(inner: SourceAdapter, options: BudgetOptions = {}) {
    this.inner = inner;
    this.id = inner.id;
    this.budget = { ...DEFAULT_SYNC_BUDGET, ...options.budget };
    this.sleep = options.sleep ?? realSleep;
    this.now = options.now ?? (() => new Date());
    this.maxWaitMs = options.maxWaitMs ?? MAX_RATE_WAIT_MS;
    this.start = inner.usage();
  }

  /** What this run spent so far. */
  spent(): { apiCalls: number; graphqlPoints: number; restCalls: number } {
    const usage = this.inner.usage();
    return { apiCalls: usage.apiCalls - this.start.apiCalls, graphqlPoints: usage.graphqlCost - this.start.graphqlCost, restCalls: this.restCalls };
  }

  private check(kind: "graphql" | "rest", operation: string): void {
    const spent = this.spent();
    const over =
      spent.apiCalls >= this.budget.apiCalls
        ? `${String(this.budget.apiCalls)} API calls`
        : kind === "graphql" && spent.graphqlPoints >= this.budget.graphqlPoints
          ? `${String(this.budget.graphqlPoints)} GraphQL points`
          : kind === "rest" && spent.restCalls >= this.budget.restCalls
            ? `${String(this.budget.restCalls)} REST calls`
            : null;
    if (over !== null) throw new SyncStop("budget", `Stopped before ${operation}: this run's budget of ${over} is spent.`);
  }

  private async call<T>(operation: string, kind: "graphql" | "rest", fn: () => Promise<T>): Promise<T> {
    for (let waits = 0; ; waits++) {
      this.check(kind, operation);
      if (kind === "rest") this.restCalls++;
      try {
        return await fn();
      } catch (error) {
        if (!isOmtError(error) || error.code !== "rate_limited") throw error;
        const waitMs = error.retryAfterMs ?? this.maxWaitMs + 1;
        if (waitMs > this.maxWaitMs || waits >= MAX_WAITS_PER_CALL) {
          const resumeAfter = new Date(this.now().getTime() + waitMs).toISOString();
          throw new SyncStop("rate_limit", `Stopped at ${operation}: ${error.message}`, resumeAfter);
        }
        await this.sleep(waitMs);
        this.waits.push({ operation, waitedMs: waitMs });
      }
    }
  }

  detect(): Promise<ChangeHint> {
    return this.call("detect", "graphql", () => this.inner.detect());
  }

  reconcile(relation: RepoRelation, cursor: string | null): Promise<RepoPage> {
    return this.call(`reconcile ${relation}`, "graphql", () => this.inner.reconcile(relation, cursor));
  }

  listTree(repo: RepoRef, oid: string, etag?: string): Promise<TreeResult> {
    return this.call("listTree", "rest", () => this.inner.listTree(repo, oid, etag));
  }

  readFiles(requests: readonly FileRequest[]): Promise<FileContent[]> {
    return this.call("readFiles", "graphql", () => this.inner.readFiles(requests));
  }

  forkAheadBy(repo: SourceRepo): Promise<number> {
    return this.call("forkAheadBy", "rest", () => this.inner.forkAheadBy(repo));
  }

  usage(): SourceUsage {
    return this.inner.usage();
  }
}
