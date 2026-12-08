import type { CatalogRepo } from "../store/catalog-repo.ts";
import type { SourceAdapter } from "../sources/adapter.ts";
import type { Detection } from "./detect.ts";
import { pages, writeEntry, type ReconcileOptions } from "./reconcile.ts";

export interface IncrementalResult {
  owned: number;
  starred: number;
  repositories: number;
}

/**
 * L1, incremental: pages each relation L0 flagged, newest first, and stops at the
 * first repository already stored unchanged (owned: same push, head and update time; starred:
 * same `starredAt`). The engine then compares counts and falls back to the full
 * reconciliation when they diverge.
 */
export async function reconcileIncremental(source: SourceAdapter, catalog: CatalogRepo, detection: Detection, options: ReconcileOptions): Promise<IncrementalResult> {
  const written = new Set<string>();
  let owned = 0;
  let starred = 0;

  if (detection.owned) {
    pagesOwned: for await (const items of pages(source, "owned")) {
      for (const repo of items) {
        const stored = catalog.getRepository(repo.nodeId);
        if (stored?.status === "active" && stored.isOwned && stored.pushedAt === repo.pushedAt && stored.headOid === repo.headOid && stored.updatedAt === repo.updatedAt) {
          break pagesOwned;
        }
        await writeEntry(source, catalog, { repo, owned: true, starredAt: stored?.status === "active" && stored.isStarred ? stored.starredAt : null }, options);
        written.add(repo.nodeId);
        owned++;
      }
    }
  }
  if (detection.starred) {
    pagesStarred: for await (const items of pages(source, "starred")) {
      for (const repo of items) {
        const stored = catalog.getRepository(repo.nodeId);
        if (stored?.status === "active" && stored.isStarred && stored.starredAt === (repo.starredAt ?? null)) break pagesStarred;
        await writeEntry(source, catalog, { repo, owned: stored?.status === "active" && stored.isOwned, starredAt: repo.starredAt ?? null }, options);
        written.add(repo.nodeId);
        starred++;
      }
    }
  }
  return { owned, starred, repositories: written.size };
}
