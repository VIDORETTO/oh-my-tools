import type { CapabilityOrigin } from "../catalog.ts";
import type { CatalogRepo, ReconcileProgress } from "../store/catalog-repo.ts";
import { buildT1Card, repoFlags } from "../extract/card.ts";
import type { RepoRelation, SourceAdapter, SourceRepo } from "../sources/adapter.ts";

/** `forks.count_as_owned`: when an owned fork counts as the user's own code (FR-006). */
export type ForkPolicy = "when_ahead" | "always" | "never";

export interface ReconcileOptions {
  forkPolicy: ForkPolicy;
  now: string;
  /** Lower-cased `owner/name` of the repositories designated as toolkit (FR-004). */
  toolkits?: ReadonlySet<string>;
  /** Node ids of toolkits already resolved: they match whatever the repository is called now (FD-011). */
  toolkitNodeIds?: ReadonlySet<string>;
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

/** Pages of one relation from `cursor` (`null`: the first page), with the cursor of the page after each. */
export async function* pages(source: SourceAdapter, relation: RepoRelation, cursor: string | null = null): AsyncGenerator<{ items: SourceRepo[]; nextCursor: string | null }> {
  do {
    const page = await source.reconcile(relation, cursor);
    yield { items: page.items, nextCursor: page.nextCursor };
    cursor = page.nextCursor;
  } while (cursor !== null);
}

/** A new L1 pass, before its first page. */
export function startProgress(mode: ReconcileProgress["mode"], relations: RepoRelation[], configKey: string, now: string): ReconcileProgress {
  return { mode, configKey, startedAt: now, relation: relations[0] ?? "owned", cursor: null, relations, owned: [], starred: [], finished: relations.length === 0 };
}

/**
 * L1, full reconciliation: every owned repository, then every star; one T1
 * capability per repository, each repository in its own transaction. The cursor
 * is saved after each page, so a stopped or killed run resumes from it (FR-012).
 */
export async function reconcileAll(source: SourceAdapter, catalog: CatalogRepo, options: ReconcileOptions, progress: ReconcileProgress): Promise<ReconcileResult> {
  const owned = new Set(progress.owned);
  const starred = new Set(progress.starred);
  const save = (): void => {
    progress.owned = [...owned];
    progress.starred = [...starred];
    catalog.saveProgress(source.id, progress);
  };

  if (!progress.finished && progress.relation === "owned") {
    for await (const page of pages(source, "owned", progress.cursor)) {
      for (const repo of page.items) {
        await writeEntry(source, catalog, { repo, owned: true, starredAt: null }, options);
        owned.add(repo.nodeId);
      }
      if (page.nextCursor === null) {
        progress.relation = "starred";
        progress.cursor = null;
      } else progress.cursor = page.nextCursor;
      save();
    }
  }
  if (!progress.finished) {
    for await (const page of pages(source, "starred", progress.cursor)) {
      for (const repo of page.items) {
        await writeEntry(source, catalog, { repo, owned: owned.has(repo.nodeId), starredAt: repo.starredAt ?? null }, options);
        starred.add(repo.nodeId);
      }
      progress.cursor = page.nextCursor;
      progress.finished = page.nextCursor === null;
      save();
    }
  }
  const seen = new Set([...owned, ...starred]);
  return { owned: owned.size, starred: starred.size, repositories: seen.size, seen };
}

/** Builds the T1 card and writes the repository, keeping fork, alias and trust state. */
export async function writeEntry(source: SourceAdapter, catalog: CatalogRepo, entry: RepoEntry, options: ReconcileOptions): Promise<void> {
  const { repo } = entry;
  const stored = catalog.getRepository(repo.nodeId);
  let forkAheadBy = stored?.forkAheadBy ?? null;
  let forkCheckedOid = stored?.forkCheckedOid ?? null;

  let origin: CapabilityOrigin = entry.owned ? "owned" : "starred";
  if (options.toolkits?.has(repo.fullName.toLowerCase()) || options.toolkitNodeIds?.has(repo.nodeId)) {
    // A designated toolkit gets high priority and T2, whatever its relation or fork state (FR-004).
    origin = "toolkit";
  } else if (entry.owned && repo.isFork) {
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
