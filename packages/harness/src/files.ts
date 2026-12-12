import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { sha256 } from "./manifest.ts";
import type { FileRecord, HarnessContext } from "./types.ts";

export class HarnessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HarnessError";
  }
}

function inside(root: string, path: string): boolean {
  const rel = relative(resolve(root), resolve(path));
  return rel === "" || (!rel.startsWith("..") && !rel.startsWith(sep) && !/^[a-zA-Z]:/.test(rel));
}

/** OT-004 guard: adapters may only write under the injected home, the data dir or declared extra roots. */
export function assertWritable(ctx: HarnessContext, path: string): void {
  const roots = [ctx.home, ctx.dataDir, ...(ctx.extraRoots ?? [])];
  if (!roots.some((root) => inside(root, path))) throw new HarnessError(`refusing to write outside the home and omt data directories: ${path}`);
}

function missingAncestors(ctx: HarnessContext, path: string): string[] {
  const missing: string[] = [];
  for (let dir = dirname(path); !ctx.fs.exists(dir) && dirname(dir) !== dir; dir = dirname(dir)) missing.unshift(dir);
  return missing;
}

/** Copies the current bytes of `path` into `<dataDir>/backups/<harness>/` and returns the copy's path (nothing when the file is absent). */
export function backupFile(ctx: HarnessContext, harness: string, path: string): string | undefined {
  const bytes = ctx.fs.readFile(path);
  if (bytes === undefined) return undefined;
  const target = join(ctx.dataDir, "backups", harness, `${sha256(bytes).slice(0, 12)}-${basename(path)}`);
  assertWritable(ctx, target);
  if (!ctx.fs.exists(target)) ctx.fs.writeFile(target, bytes);
  return target;
}

/**
 * Writes `content` to `path` after backing up what was there and returns the record the manifest keeps.
 * Pass `previous` (the record of an earlier omt install) so a re-write keeps the original "before" state.
 */
export function writeManagedFile(ctx: HarnessContext, harness: string, path: string, role: string, content: string, previous?: FileRecord): FileRecord {
  assertWritable(ctx, path);
  const before = ctx.fs.readFile(path);
  const original: Pick<FileRecord, "existedBefore" | "createdDirs"> & Partial<Pick<FileRecord, "beforeHash" | "backup">> =
    previous !== undefined
      ? { existedBefore: previous.existedBefore, createdDirs: previous.createdDirs, ...(previous.beforeHash !== undefined ? { beforeHash: previous.beforeHash } : {}), ...(previous.backup !== undefined ? { backup: previous.backup } : {}) }
      : before === undefined
        ? { existedBefore: false, createdDirs: missingAncestors(ctx, path) }
        : { existedBefore: true, createdDirs: [], beforeHash: sha256(before), backup: backupFile(ctx, harness, path)! };
  ctx.fs.writeFile(path, content);
  return { path, role, afterHash: sha256(content), ...original };
}

export type RestoreOutcome = "restored" | "removed" | "edited" | "missing";

/** Puts a file back to its pre-install state, but only if it is still exactly what omt wrote. */
export function restoreManagedFile(ctx: HarnessContext, record: FileRecord): RestoreOutcome {
  const current = ctx.fs.readFile(record.path);
  if (current === undefined) return "missing";
  if (sha256(current) !== record.afterHash) return "edited";
  if (record.existedBefore) {
    const original = record.backup === undefined ? undefined : ctx.fs.readFile(record.backup);
    if (original === undefined) return "edited";
    ctx.fs.writeFile(record.path, original);
    return "restored";
  }
  ctx.fs.removeFile(record.path);
  pruneCreatedDirs(ctx, record);
  return "removed";
}

/** Removes the directories omt created for a file, innermost first, only when they are empty. */
export function pruneCreatedDirs(ctx: HarnessContext, record: FileRecord): void {
  for (const dir of [...record.createdDirs].reverse()) ctx.fs.removeDirIfEmpty(dir);
}
