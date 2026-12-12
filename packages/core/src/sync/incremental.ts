import type { CatalogRepo, ReconcileProgress } from "../store/catalog-repo.ts";
import type { RepoRelation, SourceAdapter, SourceRepo } from "../sources/adapter.ts";
import { pages, writeEntry, type ReconcileOptions } from "./reconcile.ts";

export interface IncrementalResult {
  owned: number;
  starred: number;
  repositories: number;
  /** Node ids written. */
  written: Set<string>;
}

/**
 * L1, incremental: pages each relation L0 flagged, newest first, and stops at the
 * first repository already stored unchanged (owned: same push, head and update time; starred:
 * same `starredAt`). The engine then compares counts and falls back to the full
 * reconciliation when they diverge. With `save`, the cursor is saved after each
 * page so a stopped run resumes from it (FR-012).
 */
export async function reconcileIncremental(
  source: SourceAdapter,
  catalog: CatalogRepo,
  progress: ReconcileProgress,
  options: ReconcileOptions,
  save = true,
): Promise<IncrementalResult> {
  const owned = new Set(progress.owned);
  const starred = new Set(progress.starred);
  const persist = (): void => {
    progress.owned = [...owned];
    progress.starred = [...starred];
    if (save) catalog.saveProgress(source.id, progress);
  };

  const unchanged = (relation: RepoRelation, repo: SourceRepo): boolean => {
    const stored = catalog.getRepository(repo.nodeId);
    if (stored?.status !== "active") return false;
    return relation === "owned"
      ? stored.isOwned && stored.pushedAt === repo.pushedAt && stored.headOid === repo.headOid && stored.updatedAt === repo.updatedAt
      : stored.isStarred && stored.starredAt === (repo.starredAt ?? null);
  };

  for (let i = progress.relations.indexOf(progress.relation); !progress.finished && i >= 0 && i < progress.relations.length; i++) {
    const relation = progress.relations[i]!;
    let reachedStored = false;
    for await (const page of pages(source, relation, progress.cursor)) {
      for (const repo of page.items) {
        if (unchanged(relation, repo)) {
          reachedStored = true;
          break;
        }
        const stored = catalog.getRepository(repo.nodeId);
        const active = stored?.status === "active";
        if (relation === "owned") {
          await writeEntry(source, catalog, { repo, owned: true, starredAt: active && stored.isStarred ? stored.starredAt : null }, options);
          owned.add(repo.nodeId);
        } else {
          await writeEntry(source, catalog, { repo, owned: active && stored.isOwned, starredAt: repo.starredAt ?? null }, options);
          starred.add(repo.nodeId);
        }
      }
      progress.cursor = reachedStored ? null : page.nextCursor;
      if (progress.cursor === null) {
        const next = progress.relations[i + 1];
        if (next === undefined) progress.finished = true;
        else progress.relation = next;
      }
      persist();
      if (reachedStored) break;
    }
  }
  const written = new Set([...owned, ...starred]);
  return { owned: owned.size, starred: starred.size, repositories: written.size, written };
}
