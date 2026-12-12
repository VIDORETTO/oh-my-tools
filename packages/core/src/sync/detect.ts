import type { ChangeHint } from "../sources/adapter.ts";

/** What L0 tells about each relation, compared with the hint saved by the previous run (ADR-004, item 2). */
export interface Detection {
  changed: boolean;
  owned: boolean;
  starred: boolean;
}

/** Full reconciliation cadence when nothing forces it: daily (MASTER, sync cost table). */
export const FULL_RECONCILE_EVERY_MS = 24 * 60 * 60 * 1000;

export function compareHint(saved: ChangeHint | null, current: ChangeHint): Detection {
  if (saved === null) return { changed: true, owned: true, starred: true };
  const owned =
    saved.ownedTotal !== current.ownedTotal ||
    saved.newestOwned?.nodeId !== current.newestOwned?.nodeId ||
    saved.newestOwned?.pushedAt !== current.newestOwned?.pushedAt ||
    saved.newestOwned?.updatedAt !== current.newestOwned?.updatedAt ||
    saved.newestOwned?.headOid !== current.newestOwned?.headOid;
  const starred =
    saved.starredTotal !== current.starredTotal ||
    saved.newestStar?.nodeId !== current.newestStar?.nodeId ||
    saved.newestStar?.starredAt !== current.newestStar?.starredAt;
  return { changed: owned || starred, owned, starred };
}

/**
 * Changes L0 cannot see (rename, transfer, archive or README edit of an older
 * repository, a removed and an added star in the same interval) enter through
 * this periodic full reconciliation (ADR-004, consequences).
 */
export function isFullReconcileDue(lastFull: string | null, now: Date, everyMs: number = FULL_RECONCILE_EVERY_MS): boolean {
  return lastFull === null || now.getTime() - Date.parse(lastFull) >= everyMs;
}
