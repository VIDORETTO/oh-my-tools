import type { CapabilityOrigin } from "../catalog.ts";
import { publicId } from "../extract/card.ts";
import type { ChangeHint, RepoRelation, SourceRepo } from "../sources/adapter.ts";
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
  cards: CapabilityWrite[];
  now: string;
}

/** One capability row to write: the T1 card of a repository or a T2 subcapability. */
export interface CapabilityWrite {
  id: string;
  path: string;
  kind: string;
  name: string;
  origin: CapabilityOrigin;
  tier: string;
  flags: string[];
  card: unknown;
  cardSha: string;
}

/** A repository whose T2 capabilities are behind its head commit. */
export interface T2Pending {
  nodeId: string;
  owner: string;
  name: string;
  fullName: string;
  origin: CapabilityOrigin;
  headOid: string;
  treeEtag: string | null;
  /** Extractor version of the stored cards; `null` when never extracted. */
  t2Version: number | null;
}

/** Origins that receive T2 extraction (FR-014): the toolkit and the user's own repositories. */
export const T2_ORIGINS: readonly CapabilityOrigin[] = ["toolkit", "owned"];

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

/**
 * L1 work a stopped run left (budget, rate limit, killed process): the relation
 * being paged and the cursor of its next page, saved after each page (FR-012).
 */
export interface ReconcileProgress {
  mode: "full" | "incremental";
  /** Settings the pass started with; a change discards the progress. */
  configKey: string;
  startedAt: string;
  relation: RepoRelation;
  /** Cursor of the next page of `relation`; `null` means its first page. */
  cursor: string | null;
  /** Incremental: the relations L0 flagged. */
  relations: RepoRelation[];
  /** Node ids written so far, by relation (full: what was seen, for `markGone`). */
  owned: string[];
  starred: string[];
  /** Every page was read; what is left is the closing step (top-up and `markGone`). */
  finished: boolean;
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
  /** Unfinished L1 pass, if a run stopped in the middle of one. */
  progress: ReconcileProgress | null;
}

interface SyncStateRow {
  source_id: string;
  cursors: string;
  counts: string;
  last_run: string | null;
  last_full: string | null;
  hint: string;
  rate: string;
  errors: string;
}

const SYNC_STATE_SELECT = "SELECT source_id, cursors, counts, last_run, last_full, hint, rate, errors FROM sync_state";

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
  /** Repository flags (`archived`, `fork`, `owner_changed`…); T2 capabilities do not copy them. */
  repoFlags: string[];
  sourceId: string;
  /** Head commit the T1 card was read at, and the one the T2 capabilities were extracted at. */
  headOid: string | null;
  t2Oid: string | null;
  updatedAt: string;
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
  updated_at: string;
  status: "active" | "gone";
  repo_flags: string;
  source_id: string;
  head_oid: string | null;
  t2_oid: string | null;
}

/** Repository and capability rows of the catalog (migrations 002 and 004). */
export class CatalogRepo {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  /** Node id of the active repository called `fullName` (any case), or null. */
  findNodeId(sourceId: string, fullName: string): string | null {
    const row = this.store.db
      .prepare("SELECT node_id FROM repositories WHERE source_id = ? AND status = 'active' AND lower(full_name) = lower(?)")
      .get(sourceId, fullName) as { node_id: string } | undefined;
    return row?.node_id ?? null;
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
      this.upsertCards(repo.nodeId, write.cards, write.now);
      // Capabilities not rewritten here (T2) follow the repository's name and origin.
      const written = new Set(write.cards.map((card) => card.path));
      const others = this.store.db.prepare("SELECT path, id FROM capabilities WHERE repo_node_id = ?").all(repo.nodeId) as { path: string; id: string }[];
      const updateId = this.store.db.prepare("UPDATE capabilities SET id = ? WHERE repo_node_id = ? AND path = ?");
      for (const other of others) {
        if (written.has(other.path)) continue;
        const id = publicId(write.sourceId, repo.fullName, other.path);
        if (id === other.id) continue;
        this.moveId(repo.nodeId, other.path, other.id, id, write.now);
        updateId.run(id, repo.nodeId, other.path);
      }
      this.store.db.prepare("UPDATE capabilities SET origin = ? WHERE repo_node_id = ?").run(write.origin, repo.nodeId);
    });
  }

  /** Keeps `previous` as an alias of the capability now called `id` (OT-009). */
  private moveId(repoNodeId: string, path: string, previous: string, id: string, now: string): void {
    this.store.db
      .prepare(
        `INSERT INTO capability_aliases (alias_id, repo_node_id, path, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (alias_id) DO UPDATE SET repo_node_id = excluded.repo_node_id, path = excluded.path, created_at = excluded.created_at`,
      )
      .run(previous, repoNodeId, path, now);
    // A name taken back is the live id again, not an alias.
    this.store.db.prepare("DELETE FROM capability_aliases WHERE alias_id = ?").run(id);
  }

  /** Upserts capability rows; call inside a transaction. `updated_at` moves only when the card changed. */
  private upsertCards(repoNodeId: string, cards: readonly CapabilityWrite[], now: string): void {
    const currentId = this.store.db.prepare("SELECT id FROM capabilities WHERE repo_node_id = ? AND path = ?");
    const upsert = this.store.db.prepare(
      `INSERT INTO capabilities (repo_node_id, path, id, kind, name, origin, tier, flags, card, card_sha, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (repo_node_id, path) DO UPDATE SET
         id = excluded.id, kind = excluded.kind, name = excluded.name, origin = excluded.origin, tier = excluded.tier,
         flags = excluded.flags, card = excluded.card, card_sha = excluded.card_sha,
         updated_at = CASE WHEN capabilities.card_sha = excluded.card_sha THEN capabilities.updated_at ELSE excluded.updated_at END`,
    );
    for (const card of cards) {
      const previous = currentId.get(repoNodeId, card.path) as { id: string } | undefined;
      if (previous && previous.id !== card.id) this.moveId(repoNodeId, card.path, previous.id, card.id, now);
      else this.store.db.prepare("DELETE FROM capability_aliases WHERE alias_id = ?").run(card.id);
      upsert.run(repoNodeId, card.path, card.id, card.kind, card.name, card.origin, card.tier, JSON.stringify(card.flags), JSON.stringify(card.card), card.cardSha, now);
    }
  }

  /** Active toolkit and owned repositories whose T2 capabilities were not extracted at the current head with the current extractor version (FD-014). */
  listT2Pending(sourceId: string, t2Version: number): T2Pending[] {
    const rows = this.store.db
      .prepare(
        `SELECT node_id, owner, json_extract(metadata, '$.name') AS name, full_name, origin, head_oid, tree_etag, t2_version
           FROM repositories
          WHERE source_id = ? AND status = 'active' AND origin IN (${T2_ORIGINS.map(() => "?").join(", ")})
            AND head_oid IS NOT NULL AND (t2_oid IS NULL OR t2_oid <> head_oid OR t2_version IS NULL OR t2_version <> ?)
          ORDER BY full_name`,
      )
      .all(sourceId, ...T2_ORIGINS, t2Version) as { node_id: string; owner: string; name: string; full_name: string; origin: CapabilityOrigin; head_oid: string; tree_etag: string | null; t2_version: number | null }[];
    return rows.map((row) => ({ nodeId: row.node_id, owner: row.owner, name: row.name, fullName: row.full_name, origin: row.origin, headOid: row.head_oid, treeEtag: row.tree_etag, t2Version: row.t2_version }));
  }

  /** Fingerprint (`$.provenance.filesKey`) of each T2 capability of the repository, by path. */
  listT2Keys(repoNodeId: string): Map<string, string | null> {
    const rows = this.store.db
      .prepare("SELECT path, json_extract(card, '$.provenance.filesKey') AS files_key FROM capabilities WHERE repo_node_id = ? AND path <> ''")
      .all(repoNodeId) as { path: string; files_key: string | null }[];
    return new Map(rows.map((row) => [row.path, row.files_key]));
  }

  /**
   * Writes one repository's T2 result in one transaction: the re-extracted cards,
   * keeps the unchanged paths as they are, removes T2 capabilities no longer in
   * the tree and records the head commit and tree ETag.
   */
  writeT2(repoNodeId: string, write: { headOid: string; treeEtag: string | null; version: number; cards: CapabilityWrite[]; keep: readonly string[]; now: string }): void {
    this.store.transaction(() => {
      this.upsertCards(repoNodeId, write.cards, write.now);
      const live = new Set([...write.cards.map((card) => card.path), ...write.keep]);
      const remove = this.store.db.prepare("DELETE FROM capabilities WHERE repo_node_id = ? AND path = ?");
      for (const path of this.listT2Keys(repoNodeId).keys()) if (!live.has(path)) remove.run(repoNodeId, path);
      this.store.db.prepare("UPDATE repositories SET t2_oid = ?, tree_etag = ?, t2_version = ? WHERE node_id = ?").run(write.headOid, write.treeEtag, write.version, repoNodeId);
    });
  }

  /** Drops T2 capabilities of repositories that no longer receive T2 (e.g. no longer a toolkit nor owned). */
  clearIneligibleT2(sourceId: string): number {
    let removed = 0;
    this.store.transaction(() => {
      const result = this.store.db
        .prepare(
          `DELETE FROM capabilities WHERE path <> '' AND repo_node_id IN (
             SELECT node_id FROM repositories WHERE source_id = ? AND origin NOT IN (${T2_ORIGINS.map(() => "?").join(", ")}))`,
        )
        .run(sourceId, ...T2_ORIGINS);
      removed = Number(result.changes);
      this.store.db
        .prepare(`UPDATE repositories SET t2_oid = NULL, tree_etag = NULL, t2_version = NULL WHERE source_id = ? AND origin NOT IN (${T2_ORIGINS.map(() => "?").join(", ")})`)
        .run(sourceId, ...T2_ORIGINS);
    });
    return removed;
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
    const select = `SELECT c.id, c.repo_node_id, c.path, c.kind, c.name, c.origin, c.tier, c.flags, c.card, c.card_sha, c.updated_at, r.status, r.flags AS repo_flags, r.source_id, r.head_oid, r.t2_oid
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
      repoFlags: JSON.parse(row.repo_flags) as string[],
      sourceId: row.source_id,
      headOid: row.head_oid,
      t2Oid: row.t2_oid,
      updatedAt: row.updated_at,
    };
  }

  /** Every public id that resolves, current ids and aliases: the candidates of a "did you mean" (AC-035). */
  listCapabilityIds(): string[] {
    const rows = this.store.db.prepare("SELECT id FROM capabilities UNION SELECT alias_id FROM capability_aliases").all() as { id: string }[];
    return rows.map((row) => row.id);
  }

  getSyncState(sourceId: string): StoredSyncState | null {
    const row = this.store.db.prepare(`${SYNC_STATE_SELECT} WHERE source_id = ?`).get(sourceId) as SyncStateRow | undefined;
    return row ? toSyncState(row) : null;
  }

  listSyncStates(): StoredSyncState[] {
    return (this.store.db.prepare(`${SYNC_STATE_SELECT} ORDER BY source_id`).all() as unknown as SyncStateRow[]).map(toSyncState);
  }

  /** Saves (or, with `null`, clears) the unfinished L1 pass; called after each page. */
  saveProgress(sourceId: string, progress: ReconcileProgress | null): void {
    this.store.db
      .prepare(`INSERT INTO sync_state (source_id, cursors) VALUES (?, ?) ON CONFLICT (source_id) DO UPDATE SET cursors = excluded.cursors`)
      .run(sourceId, JSON.stringify(progress === null ? {} : { progress }));
  }

  /** Saves a finished run: counts, quota, the L0 hint and, after a full reconciliation, its time. Clears the L1 progress. */
  recordRun(sourceId: string, run: { counts: Record<string, number>; rate: RateSnapshot; hint: ChangeHint | null; configKey: string; full: boolean; now: string }): void {
    this.store.db
      .prepare(
        `INSERT INTO sync_state (source_id, counts, last_run, rate, hint, last_full, cursors) VALUES (?, ?, ?, ?, ?, ?, '{}')
         ON CONFLICT (source_id) DO UPDATE SET counts = excluded.counts, last_run = excluded.last_run, rate = excluded.rate,
           hint = excluded.hint, last_full = COALESCE(excluded.last_full, sync_state.last_full), cursors = '{}'`,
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

function toSyncState(row: SyncStateRow): StoredSyncState {
  const { configKey, ...hint } = JSON.parse(row.hint) as Partial<ChangeHint> & { configKey?: string };
  const rate = JSON.parse(row.rate) as Partial<RateSnapshot>;
  const cursors = JSON.parse(row.cursors) as { progress?: ReconcileProgress };
  return {
    progress: cursors.progress ?? null,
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
