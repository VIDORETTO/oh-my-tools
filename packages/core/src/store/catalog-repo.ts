import type { CapabilityOrigin } from "../catalog.ts";
import type { BuiltCard } from "../extract/card.ts";
import type { ChangeHint, SourceRepo } from "../sources/adapter.ts";
import type { Store } from "./store.ts";

/** What the store remembers about a repository between runs. */
export interface StoredRepository {
  nodeId: string;
  fullName: string;
  owner: string;
  origin: CapabilityOrigin;
  flags: string[];
  isOwned: boolean;
  isStarred: boolean;
  starredAt: string | null;
  pushedAt: string | null;
  /** Source `updatedAt` from the stored metadata: renames and metadata edits move it. */
  updatedAt: string | null;
  headOid: string | null;
  forkAheadBy: number | null;
  forkCheckedOid: string | null;
  status: "active" | "gone";
}

export interface RepositoryWrite {
  sourceId: string;
  repo: SourceRepo;
  origin: CapabilityOrigin;
  isOwned: boolean;
  isStarred: boolean;
  starredAt: string | null;
  flags: string[];
  forkAheadBy: number | null;
  forkCheckedOid: string | null;
  cards: BuiltCard[];
  now: string;
}

export interface SyncError {
  source: string;
  at: string;
  code: string;
  message: string;
}

export interface RateSnapshot {
  remaining: number | null;
  limit: number | null;
  resetAt: string | null;
}

export interface StoredSyncState {
  sourceId: string;
  lastRun: string | null;
  lastFull: string | null;
  hint: ChangeHint | null;
  /** Settings the last full reconciliation ran with; a change forces a new one. */
  configKey: string | null;
  counts: Record<string, number>;
  rate: RateSnapshot;
  errors: SyncError[];
}

/** A capability found by its public id or by one of its aliases (FR-025). */
export interface ResolvedCapability {
  id: string;
  repoNodeId: string;
  path: string;
  kind: string;
  name: string;
  origin: CapabilityOrigin;
  tier: string;
  flags: string[];
  card: unknown;
  cardSha: string;
  status: "active" | "gone";
}

const ERRORS_KEPT = 10;

interface RepositoryRow {
  node_id: string;
  full_name: string;
  owner: string;
  origin: CapabilityOrigin;
  flags: string;
  is_owned: number;
  is_starred: number;
  starred_at: string | null;
  pushed_at: string | null;
  updated_at: string | null;
  head_oid: string | null;
  fork_ahead_by: number | null;
  fork_checked_oid: string | null;
  status: "active" | "gone";
}

interface CapabilityRow {
  id: string;
  repo_node_id: string;
  path: string;
  kind: string;
  name: string;
  origin: CapabilityOrigin;
  tier: string;
  flags: string;
  card: string;
  card_sha: string;
  status: "active" | "gone";
}

/** Repository and capability rows of the catalog (migrations 002 and 004). */
export class CatalogRepo {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  getRepository(nodeId: string): StoredRepository | null {
    const row = this.store.db
      .prepare(
        `SELECT node_id, full_name, owner, origin, flags, is_owned, is_starred, starred_at, pushed_at, json_extract(metadata, '$.updatedAt') AS updated_at,
                head_oid, fork_ahead_by, fork_checked_oid, status
           FROM repositories WHERE node_id = ?`,
      )
      .get(nodeId) as RepositoryRow | undefined;
    if (!row) return null;
    return {
      nodeId: row.node_id,
      fullName: row.full_name,
      owner: row.owner,
      origin: row.origin,
      flags: JSON.parse(row.flags) as string[],
      isOwned: row.is_owned === 1,
      isStarred: row.is_starred === 1,
      starredAt: row.starred_at,
      pushedAt: row.pushed_at,
      updatedAt: row.updated_at,
      headOid: row.head_oid,
      forkAheadBy: row.fork_ahead_by,
      forkCheckedOid: row.fork_checked_oid,
      status: row.status,
    };
  }

  /**
   * Writes a repository and all its capabilities in one transaction: never half a repository.
   * A capability whose public id changes (rename, transfer) keeps its old id as an alias,
   * recorded in the same transaction that updates the id (OT-009).
   */
  writeRepository(write: RepositoryWrite): void {
    const { repo } = write;
    this.store.transaction(() => {
      this.store.db
        .prepare(
          `INSERT INTO repositories (node_id, source_id, full_name, owner, origin, is_owned, is_starred, is_private, flags,
             head_oid, readme_oid, pushed_at, starred_at, fork_ahead_by, fork_checked_oid, metadata, status, first_seen, last_seen)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
           ON CONFLICT (node_id) DO UPDATE SET
             source_id = excluded.source_id, full_name = excluded.full_name, owner = excluded.owner, origin = excluded.origin,
             is_owned = excluded.is_owned, is_starred = excluded.is_starred, is_private = excluded.is_private, flags = excluded.flags,
             head_oid = excluded.head_oid, readme_oid = excluded.readme_oid, pushed_at = excluded.pushed_at, starred_at = excluded.starred_at,
             fork_ahead_by = excluded.fork_ahead_by, fork_checked_oid = excluded.fork_checked_oid, metadata = excluded.metadata,
             status = 'active', last_seen = excluded.last_seen`,
        )
        .run(
          repo.nodeId,
          write.sourceId,
          repo.fullName,
          repo.owner,
          write.origin,
          write.isOwned ? 1 : 0,
          write.isStarred ? 1 : 0,
          repo.isPrivate ? 1 : 0,
          JSON.stringify(write.flags),
          repo.headOid,
          repo.readme?.oid ?? null,
          repo.pushedAt,
          write.starredAt,
          write.forkAheadBy,
          write.forkCheckedOid,
          JSON.stringify({ ...repo, readme: repo.readme ? { oid: repo.readme.oid } : null }),
          write.now,
          write.now,
        );
      const currentId = this.store.db.prepare("SELECT id FROM capabilities WHERE repo_node_id = ? AND path = ?");
      const addAlias = this.store.db.prepare(
        `INSERT INTO capability_aliases (alias_id, repo_node_id, path, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (alias_id) DO UPDATE SET repo_node_id = excluded.repo_node_id, path = excluded.path, created_at = excluded.created_at`,
      );
      const dropAlias = this.store.db.prepare("DELETE FROM capability_aliases WHERE alias_id = ?");
      const upsert = this.store.db.prepare(
        `INSERT INTO capabilities (repo_node_id, path, id, kind, name, origin, tier, flags, card, card_sha, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (repo_node_id, path) DO UPDATE SET
           id = excluded.id, kind = excluded.kind, name = excluded.name, origin = excluded.origin, tier = excluded.tier,
           flags = excluded.flags, card = excluded.card, card_sha = excluded.card_sha,
           updated_at = CASE WHEN capabilities.card_sha = excluded.card_sha THEN capabilities.updated_at ELSE excluded.updated_at END`,
      );
      for (const card of write.cards) {
        const previous = currentId.get(repo.nodeId, card.path) as { id: string } | undefined;
        if (previous && previous.id !== card.id) addAlias.run(previous.id, repo.nodeId, card.path, write.now);
        // A name taken back is the live id again, not an alias.
        dropAlias.run(card.id);
        upsert.run(repo.nodeId, card.path, card.id, card.kind, card.name, card.origin, card.tier, JSON.stringify(card.flags), JSON.stringify(card.card), card.cardSha, write.now);
      }
    });
  }

  /** Marks `gone` every active repository of the source that the full reconciliation did not see; rows stay. */
  markGone(sourceId: string, seen: ReadonlySet<string>): number {
    const active = this.store.db.prepare("SELECT node_id FROM repositories WHERE source_id = ? AND status = 'active'").all(sourceId) as { node_id: string }[];
    const gone = active.map((r) => r.node_id).filter((nodeId) => !seen.has(nodeId));
    if (gone.length === 0) return 0;
    const update = this.store.db.prepare("UPDATE repositories SET status = 'gone' WHERE node_id = ?");
    this.store.transaction(() => {
      for (const nodeId of gone) update.run(nodeId);
    });
    return gone.length;
  }

  /** Active owned and starred repositories of the source, for the L0 count check. */
  countRelations(sourceId: string): { owned: number; starred: number } {
    const row = this.store.db
      .prepare(
        `SELECT COALESCE(SUM(is_owned), 0) AS owned, COALESCE(SUM(is_starred), 0) AS starred
           FROM repositories WHERE source_id = ? AND status = 'active'`,
      )
      .get(sourceId) as { owned: number; starred: number };
    return { owned: row.owned, starred: row.starred };
  }

  countCapabilities(): number {
    const row = this.store.db
      .prepare("SELECT COUNT(*) AS n FROM capabilities c JOIN repositories r ON r.node_id = c.repo_node_id WHERE r.status = 'active'")
      .get() as { n: number };
    return row.n;
  }

  /** Finds a capability by its public id, or by an alias left by a rename or transfer. Active rows win. */
  resolveCapability(id: string): ResolvedCapability | null {
    const select = `SELECT c.id, c.repo_node_id, c.path, c.kind, c.name, c.origin, c.tier, c.flags, c.card, c.card_sha, r.status
                      FROM capabilities c JOIN repositories r ON r.node_id = c.repo_node_id`;
    const direct = this.store.db.prepare(`${select} WHERE c.id = ? ORDER BY r.status = 'active' DESC LIMIT 1`).get(id) as CapabilityRow | undefined;
    const row =
      direct ??
      (this.store.db
        .prepare(`${select} JOIN capability_aliases a ON a.repo_node_id = c.repo_node_id AND a.path = c.path WHERE a.alias_id = ?`)
        .get(id) as CapabilityRow | undefined);
    if (!row) return null;
    return {
      id: row.id,
      repoNodeId: row.repo_node_id,
      path: row.path,
      kind: row.kind,
      name: row.name,
      origin: row.origin,
      tier: row.tier,
      flags: JSON.parse(row.flags) as string[],
      card: JSON.parse(row.card) as unknown,
      cardSha: row.card_sha,
      status: row.status,
    };
  }

  getSyncState(sourceId: string): StoredSyncState | null {
    const row = this.store.db.prepare("SELECT source_id, counts, last_run, last_full, hint, rate, errors FROM sync_state WHERE source_id = ?").get(sourceId) as
      | { source_id: string; counts: string; last_run: string | null; last_full: string | null; hint: string; rate: string; errors: string }
      | undefined;
    return row ? toSyncState(row) : null;
  }

  listSyncStates(): StoredSyncState[] {
    const rows = this.store.db.prepare("SELECT source_id, counts, last_run, last_full, hint, rate, errors FROM sync_state ORDER BY source_id").all() as {
      source_id: string;
      counts: string;
      last_run: string | null;
      last_full: string | null;
      hint: string;
      rate: string;
      errors: string;
    }[];
    return rows.map(toSyncState);
  }

  /** Saves a finished run: counts, quota, the L0 hint and, after a full reconciliation, its time. */
  recordRun(sourceId: string, run: { counts: Record<string, number>; rate: RateSnapshot; hint: ChangeHint | null; configKey: string; full: boolean; now: string }): void {
    this.store.db
      .prepare(
        `INSERT INTO sync_state (source_id, counts, last_run, rate, hint, last_full) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (source_id) DO UPDATE SET counts = excluded.counts, last_run = excluded.last_run, rate = excluded.rate,
           hint = excluded.hint, last_full = COALESCE(excluded.last_full, sync_state.last_full)`,
      )
      .run(sourceId, JSON.stringify(run.counts), run.now, JSON.stringify(run.rate), JSON.stringify({ ...run.hint, configKey: run.configKey }), run.full ? run.now : null);
  }

  /** Keeps the most recent errors of the source for `status` (FR-011). */
  recordError(error: SyncError): void {
    const previous = this.getSyncState(error.source)?.errors ?? [];
    const errors = [error, ...previous].slice(0, ERRORS_KEPT);
    this.store.db
      .prepare(`INSERT INTO sync_state (source_id, errors) VALUES (?, ?) ON CONFLICT (source_id) DO UPDATE SET errors = excluded.errors`)
      .run(error.source, JSON.stringify(errors));
  }
}

function toSyncState(row: { source_id: string; counts: string; last_run: string | null; last_full: string | null; hint: string; rate: string; errors: string }): StoredSyncState {
  const { configKey, ...hint } = JSON.parse(row.hint) as Partial<ChangeHint> & { configKey?: string };
  const rate = JSON.parse(row.rate) as Partial<RateSnapshot>;
  return {
    sourceId: row.source_id,
    lastRun: row.last_run,
    lastFull: row.last_full,
    hint: typeof hint.starredTotal === "number" ? (hint as ChangeHint) : null,
    configKey: configKey ?? null,
    counts: JSON.parse(row.counts) as Record<string, number>,
    rate: { remaining: rate.remaining ?? null, limit: rate.limit ?? null, resetAt: rate.resetAt ?? null },
    errors: JSON.parse(row.errors) as SyncError[],
  };
}
