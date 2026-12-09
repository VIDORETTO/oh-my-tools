import { closeSync, openSync, readFileSync, statSync, unlinkSync, writeSync } from "node:fs";
import { OmtError } from "../errors.ts";

/** A lock older than this is stale even when its PID still exists (plan: 30 min). */
export const LOCK_STALE_MS = 30 * 60 * 1000;
/** An unreadable lock (process died between creating and writing it) is stale after this. */
const UNREADABLE_STALE_MS = 10_000;

/** Content of `sync.lock`. */
export interface LockInfo {
  pid: number;
  startedAt: string;
}

export interface LockOptions {
  now?: () => Date;
  /** Whether a process with this PID exists; defaults to `process.kill(pid, 0)`. */
  isAlive?: (pid: number) => boolean;
  pid?: number;
}

export interface SyncLock {
  readonly file: string;
  release(): void;
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function readLock(file: string): { info: LockInfo | null; raw: string; mtimeMs: number } | null {
  try {
    const raw = readFileSync(file, "utf8");
    const mtimeMs = statSync(file).mtimeMs;
    let info: LockInfo | null = null;
    try {
      const parsed = JSON.parse(raw) as Partial<LockInfo>;
      if (typeof parsed.pid === "number" && typeof parsed.startedAt === "string") info = { pid: parsed.pid, startedAt: parsed.startedAt };
    } catch {
      info = null;
    }
    return { info, raw, mtimeMs };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/**
 * Takes the catalog's `sync.lock` with `open(..., 'wx')` (FR-012, AC-029). A lock
 * whose PID no longer exists, or older than 30 min, is stale and replaced, so a
 * killed sync never blocks the next one for good.
 */
export function acquireSyncLock(file: string, options: LockOptions = {}): SyncLock {
  const now = options.now ?? (() => new Date());
  const isAlive = options.isAlive ?? processExists;
  const info: LockInfo = { pid: options.pid ?? process.pid, startedAt: now().toISOString() };

  for (let attempt = 0; attempt < 2; attempt++) {
    let fd: number;
    try {
      fd = openSync(file, "wx");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const held = readLock(file);
      if (held === null) continue; // released in between: try again
      const ageMs = now().getTime() - (held.info ? Date.parse(held.info.startedAt) : held.mtimeMs);
      const stale = held.info === null ? ageMs > UNREADABLE_STALE_MS : !isAlive(held.info.pid) || ageMs > LOCK_STALE_MS;
      if (!stale) {
        const since = held.info ? ` (process ${String(held.info.pid)}, since ${held.info.startedAt})` : "";
        throw new OmtError("sync_in_progress", `A sync is already in progress for this catalog${since}. Wait for it to finish and run \`omt sync\` again.`, {
          hint: `if no omt is running, delete ${file}`,
        });
      }
      // Remove the stale lock only if it is still the one just read.
      const again = readLock(file);
      if (again !== null && again.raw === held.raw) {
        try {
          unlinkSync(file);
        } catch (unlinkError) {
          if ((unlinkError as NodeJS.ErrnoException).code !== "ENOENT") throw unlinkError;
        }
      }
      continue;
    }
    try {
      writeSync(fd, JSON.stringify(info));
    } finally {
      closeSync(fd);
    }
    let released = false;
    return {
      file,
      release() {
        if (released) return;
        released = true;
        const held = readLock(file);
        if (held?.info?.pid === info.pid && held.info.startedAt === info.startedAt) unlinkSync(file);
      },
    };
  }
  throw new OmtError("sync_in_progress", "A sync is already in progress for this catalog. Wait for it to finish and run `omt sync` again.", {
    hint: `if no omt is running, delete ${file}`,
  });
}
