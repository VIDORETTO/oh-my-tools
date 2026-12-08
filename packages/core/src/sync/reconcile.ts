import type { CapabilityOrigin } from "../catalog.ts";
import type { CatalogRepo } from "../store/catalog-repo.ts";
import { buildT1Card, repoFlags } from "../extract/card.ts";
import type { RepoRelation, SourceAdapter, SourceRepo } from "../sources/adapter.ts";

/** `forks.count_as_owned`: when an owned fork counts as the user's own code (FR-006). */
export type ForkPolicy = "when_ahead" | "always" | "never";

export interface ReconcileOptions {
  forkPolicy: ForkPolicy;
  now: string;
}

export interface ReconcileResult {
  owned: number;
  starred: number;
  /** Distinct repositories written (a starred own repository counts once). */
  repositories: number;
  /** Node ids seen in this pass. */
  seen: Set<string>;
}

/** One repository as a relation page shows it, with what is known about the other relation. */
export interface RepoEntry {
  repo: SourceRepo;
  owned: boolean;
  starredAt: string | null;
}

/** Trust alert set when a repository's owner changes under the same node id (FR-025); it stays once set. */
export const OWNER_CHANGED = "owner_changed";

export async function* pages(source: SourceAdapter, relation: RepoRelation): AsyncGenerator<SourceRepo[]> {
  let cursor: string | null = null;
  do {
    const page = await source.reconcile(relation, cursor);
    yield page.items;
    cursor = page.nextCursor;
  } while (cursor !== null);
}

/**
 * L1, full reconciliation: every owned repository, then every star; one T1
 * capability per repository, each repository in its own transaction.
 */
export async function reconcileAll(source: SourceAdapter, catalog: CatalogRepo, options: ReconcileOptions): Promise<ReconcileResult> {
  const seen = new Map<string, RepoEntry>();
  let owned = 0;
  let starred = 0;

  for await (const items of pages(source, "owned")) {
    for (const repo of items) {
      seen.set(repo.nodeId, { repo, owned: true, starredAt: null });
      await writeEntry(source, catalog, { repo, owned: true, starredAt: null }, options);
      owned++;
    }
  }
  for await (const items of pages(source, "starred")) {
    for (const repo of items) {
      const before = seen.get(repo.nodeId);
      const entry: RepoEntry = { repo: before?.repo ?? repo, owned: before?.owned ?? false, starredAt: repo.starredAt ?? null };
      seen.set(repo.nodeId, entry);
      await writeEntry(source, catalog, entry, options);
      starred++;
    }
  }
  return { owned, starred, repositories: seen.size, seen: new Set(seen.keys()) };
}

/** Builds the T1 card and writes the repository, keeping fork, alias and trust state. */
export async function writeEntry(source: SourceAdapter, catalog: CatalogRepo, entry: RepoEntry, options: ReconcileOptions): Promise<void> {
  const { repo } = entry;
  const stored = catalog.getRepository(repo.nodeId);
  let forkAheadBy = stored?.forkAheadBy ?? null;
  let forkCheckedOid = stored?.forkCheckedOid ?? null;

  let origin: CapabilityOrigin = entry.owned ? "owned" : "starred";
  if (entry.owned && repo.isFork) {
    if (options.forkPolicy === "never") origin = "external";
    else if (options.forkPolicy === "when_ahead") {
      // Compare is cached by head OID: an unchanged fork costs no call.
      if (forkCheckedOid === null || forkCheckedOid !== repo.headOid) {
        forkAheadBy = await source.forkAheadBy(repo);
        forkCheckedOid = repo.headOid;
      }
      origin = (forkAheadBy ?? 0) > 0 ? "owned" : "external";
    }
  }

  const ownerChanged = stored !== null && (stored.flags.includes(OWNER_CHANGED) || stored.owner.toLowerCase() !== repo.owner.toLowerCase());
  const flags = repoFlags(repo);
  const card = buildT1Card(repo, origin, source.id, options.now);
  if (ownerChanged) {
    flags.push(OWNER_CHANGED);
    card.flags.push(OWNER_CHANGED);
  }
  catalog.writeRepository({
    sourceId: source.id,
    repo,
    origin,
    isOwned: entry.owned,
    isStarred: entry.starredAt !== null,
    starredAt: entry.starredAt,
    flags,
    forkAheadBy,
    forkCheckedOid,
    cards: [card],
    now: options.now,
  });
}
