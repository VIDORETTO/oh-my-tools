import { parse as parseToml } from "smol-toml";

/**
 * Toolkit segmentation by structure (FR-014, AC-044, MASTER §12.3). A directory
 * is a capability when it has its own README or manifest and either sits in a
 * collection folder (most of whose direct children have their own README or
 * manifest) or is declared as a workspace member (npm, pnpm, Cargo, uv).
 * Collection names are never listed: common names only lower the threshold.
 */

/** Share of children with their own README or manifest that makes a collection. TK-012 calibrates it. */
export const COLLECTION_THRESHOLD = 0.6;
/** Threshold when the folder has a common collection name: the name reinforces, never decides. */
export const REINFORCED_THRESHOLD = 0.5;
const REINFORCING_NAMES = new Set(["tools", "skills", "packages", "apps", "plugins", "scripts", "cmd"]);
/** A collection has at least this many child directories (a toolkit may have a single kit, AC-009). */
export const MIN_COLLECTION_CHILDREN = 1;

/** A skill file is an explicit capability marker: its folder is a capability wherever it sits (S2: a lone `template/SKILL.md` beside a collection). */
const MARKER_FILE = /^skill\.md$/i;

/** Hidden, dependency and test-data folders are never capabilities nor collections. */
const IGNORED_DIR = /^(\..*|node_modules|vendor|__pycache__|tests?|__tests__|fixtures|__fixtures__|testdata)$/i;
const SIGNAL_FILE =
  /^(readme(\.[a-z]+)?|package\.json|pyproject\.toml|cargo\.toml|go\.mod|skill\.md|agents\.md|claude\.md|server\.json|action\.ya?ml|dockerfile|(docker-)?compose\.ya?ml|openapi\.(ya?ml|json)|gemini-extension\.json|cookiecutter\.json|copier\.ya?ml)$/i;

export interface Segment {
  /** Directory of the capability, relative to the repository root. */
  path: string;
  reason: "collection" | "workspace" | "marker";
}

interface Dir {
  files: Set<string>;
  children: Set<string>;
}

function parentOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function buildDirs(blobPaths: readonly string[]): Map<string, Dir> {
  const dirs = new Map<string, Dir>([["", { files: new Set(), children: new Set() }]]);
  const dir = (path: string): Dir => {
    let found = dirs.get(path);
    if (!found) {
      found = { files: new Set(), children: new Set() };
      dirs.set(path, found);
      dir(parentOf(path)).children.add(path);
    }
    return found;
  };
  for (const path of blobPaths) dir(parentOf(path)).files.add(baseName(path));
  return dirs;
}

function ignored(path: string): boolean {
  return path.split("/").some((part) => IGNORED_DIR.test(part));
}

function hasOwnSignal(dirs: Map<string, Dir>, path: string): boolean {
  const dir = dirs.get(path);
  if (!dir) return false;
  if ([...dir.files].some((file) => SIGNAL_FILE.test(file))) return true;
  return dirs.get(`${path}/.claude-plugin`)?.files.has("plugin.json") ?? false;
}

function globToRegExp(pattern: string): RegExp {
  const clean = pattern.replace(/^\.\//, "").replace(/\/+$/, "");
  const source = clean
    .split("/")
    .map((part) => (part === "**" ? ".+" : part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]")))
    .join("/");
  return new RegExp(`^${source}$`);
}

export interface SegmentOptions {
  /** Workspace member patterns of the repository root (see `workspacePatterns`). */
  workspaces?: readonly string[];
  threshold?: number;
}

export function segment(blobPaths: readonly string[], options: SegmentOptions = {}): Segment[] {
  const threshold = options.threshold ?? COLLECTION_THRESHOLD;
  const dirs = buildDirs(blobPaths);
  const found = new Map<string, Segment["reason"]>();

  // Workspace members first: declared by the repository itself.
  const include = (options.workspaces ?? []).filter((p) => !p.startsWith("!")).map(globToRegExp);
  const exclude = (options.workspaces ?? []).filter((p) => p.startsWith("!")).map((p) => globToRegExp(p.slice(1)));
  for (const path of dirs.keys()) {
    if (path === "" || ignored(path)) continue;
    if (include.some((re) => re.test(path)) && !exclude.some((re) => re.test(path)) && hasOwnSignal(dirs, path)) found.set(path, "workspace");
  }

  // Explicit markers: a folder with its own SKILL.md, in or out of a collection.
  for (const [path, dir] of dirs) {
    if (path === "" || ignored(path) || found.has(path)) continue;
    if ([...dir.files].some((file) => MARKER_FILE.test(file))) found.set(path, "marker");
  }

  // Collections, top-down; the root itself is not a collection (its README is the T1 card).
  const queue = [...(dirs.get("")?.children ?? [])];
  while (queue.length > 0) {
    const path = queue.shift()!;
    if (ignored(path) || found.has(path)) continue;
    const children = [...(dirs.get(path)?.children ?? [])].filter((child) => !ignored(child));
    const withSignal = children.filter((child) => hasOwnSignal(dirs, child));
    const limit = REINFORCING_NAMES.has(baseName(path).toLowerCase()) ? Math.min(threshold, REINFORCED_THRESHOLD) : threshold;
    if (children.length >= MIN_COLLECTION_CHILDREN && withSignal.length / children.length >= limit) {
      for (const child of withSignal) if (!found.has(child)) found.set(child, "collection");
    }
    for (const child of children) if (!found.has(child)) queue.push(child);
  }

  // A capability owns its subtree: drop anything nested in another one.
  const paths = [...found.keys()].sort();
  return paths.filter((path) => !paths.some((other) => other !== path && path.startsWith(`${other}/`))).map((path) => ({ path, reason: found.get(path)! }));
}

/** Root files that may declare workspace members. */
export const WORKSPACE_FILES = ["package.json", "pnpm-workspace.yaml", "Cargo.toml", "pyproject.toml"] as const;

/** Workspace member patterns from root manifests (npm/yarn, pnpm, Cargo, uv); unreadable files are skipped. */
export function workspacePatterns(rootFiles: ReadonlyMap<string, string>): string[] {
  const patterns: string[] = [];
  const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  const get = (name: string) => [...rootFiles].find(([path]) => path.toLowerCase() === name.toLowerCase())?.[1];

  const pkg = get("package.json");
  if (pkg !== undefined) {
    try {
      const workspaces = (JSON.parse(pkg) as { workspaces?: unknown }).workspaces;
      patterns.push(...strings(workspaces), ...strings((workspaces as { packages?: unknown } | undefined)?.packages));
    } catch {
      // Not JSON: no workspaces.
    }
  }
  const pnpm = get("pnpm-workspace.yaml");
  if (pnpm !== undefined) {
    let inPackages = false;
    for (const line of pnpm.split(/\r?\n/)) {
      if (/^\S/.test(line)) inPackages = /^packages\s*:/.test(line);
      const item = inPackages ? /^\s+-\s*["']?([^"'#]+?)["']?\s*(#.*)?$/.exec(line) : null;
      if (item) patterns.push(item[1]!);
    }
  }
  for (const [name, keys] of [
    ["Cargo.toml", ["workspace"]],
    ["pyproject.toml", ["tool", "uv", "workspace"]],
  ] as const) {
    const text = get(name);
    if (text === undefined) continue;
    try {
      let value: unknown = parseToml(text);
      for (const key of keys) value = (value as Record<string, unknown> | undefined)?.[key];
      patterns.push(...strings((value as { members?: unknown } | undefined)?.members), ...strings((value as { exclude?: unknown } | undefined)?.exclude).map((p) => `!${p}`));
    } catch {
      // Invalid TOML: no workspaces.
    }
  }
  return patterns;
}
