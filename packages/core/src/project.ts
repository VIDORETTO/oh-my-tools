import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";

export interface Project {
  /** Normalized remote (`host/owner/name`, lowercase) or, without a remote, the absolute root path. */
  id: string;
  /** Root of the git repository. */
  root: string;
}

function git(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  } catch {
    return null;
  }
}

/** `git@host:o/n.git`, `ssh://git@host/o/n`, `https://user:pw@host/o/n.git` → `host/o/n`, lowercase, without credentials. */
export function normalizeRemote(url: string): string | null {
  const trimmed = url.trim();
  let host: string;
  let path: string;
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)(.+)$/.exec(trimmed);
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(trimmed);
  if (scheme?.[1] !== undefined && scheme[2] !== undefined) {
    host = scheme[1];
    path = scheme[2];
  } else if (scp?.[1] !== undefined && scp[2] !== undefined) {
    host = scp[1];
    path = scp[2];
  } else {
    return null;
  }
  path = path.replace(/\/+$/, "").replace(/\.git$/i, "");
  if (host === "" || path === "") return null;
  return `${host}/${path}`.toLowerCase();
}

/** Long, case-correct form of an existing path (expands Windows 8.3 names such as RUNNER~1), so ids stay stable. */
function canonical(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

/** The project of a working directory: the git root and its normalized remote; `null` outside a repository (spec, "Limits"). */
export function resolveProject(cwd: string): Project | null {
  const dir = resolve(cwd);
  if (!existsSync(dir)) return null;
  const top = git(dir, ["rev-parse", "--show-toplevel"]);
  if (top === null || top === "") return null;
  const root = canonical(resolve(top));
  const remote = git(root, ["remote", "get-url", "origin"]) ?? git(root, ["config", "--get-regexp", "^remote\\..*\\.url$"])?.split(/\s+/)[1] ?? null;
  const id = remote === null ? null : normalizeRemote(remote);
  return { id: id ?? root, root };
}
