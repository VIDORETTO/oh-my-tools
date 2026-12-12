/**
 * Spike S2 (TK-012): precision and coverage of toolkit segmentation and kind
 * detectors on real toolkits. Read-only: every request goes through
 * createGitHubClient (TK-003 guard).
 *
 *   npx tsx scripts/spikes/s2-extraction.ts --plan                       # planned calls, no network
 *   npx tsx scripts/spikes/s2-extraction.ts --fetch                      # reads GitHub, fills the local cache; reruns read only missing files
 *   npx tsx scripts/spikes/s2-extraction.ts --out docs/spikes/S2-extraction.md   # offline, from the cache
 *
 * The cache (trees and file contents) and the per-capability detail of the
 * author's private repository live in eval/local/ (git-ignored). The versioned
 * report holds only aggregates for private repositories.
 *
 * Truth (expected capabilities) comes from `eval/local/s2-truth.json` for the
 * author's toolkit and from TRUTH below for public third-party repositories.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BUILTIN_DETECTORS, detectKind, filesToRead, type CapabilityKind } from "../../packages/core/src/extract/detectors/index.ts";
import { segment, WORKSPACE_FILES, workspacePatterns } from "../../packages/core/src/extract/segment.ts";
import type { FileContent, RepoRef, TreeEntry } from "../../packages/core/src/sources/adapter.ts";
import { createGitHubClient } from "../../packages/source-github/src/client.ts";
import { ghCredentialProvider } from "../../packages/source-github/src/credentials/index.ts";
import { createGitHubSource } from "../../packages/source-github/src/source.ts";

const ROOT = process.cwd();
const CACHE_DIR = join(ROOT, "eval", "local", "s2-cache");
const TRUTH_FILE = join(ROOT, "eval", "local", "s2-truth.json");
const DETAIL_FILE = join(ROOT, "eval", "local", "s2-detail.md");
const PATHS_PER_CALL = 50;
const MANIFEST_MAX_BYTES = 256 * 1024;

interface Target {
  repo: string;
  role: string;
  /** Private repositories are reported as aggregates only. */
  private: boolean;
  /** Paths of the capabilities a person reading the tree would list. Absent: read from TRUTH_FILE. */
  truth?: string[];
}

/** The author's private toolkit is named only in eval/local/s2-truth.json (git-ignored): each key is an `owner/name`. */
const AUTHOR_TARGETS: Target[] = Object.keys(readJson<Record<string, string[]>>(TRUTH_FILE) ?? {}).map((repo) => ({ repo, role: "author's toolkit (kits/, skills/, video/)", private: true }));

const TARGETS: Target[] = [
  ...AUTHOR_TARGETS,
  { repo: "modelcontextprotocol/servers", role: "third party: MCP servers monorepo", private: false },
  { repo: "anthropics/skills", role: "third party: skills in skills/", private: false },
];

/** Public repositories: what a person reading the tree (README/manifest per folder) would list as capabilities. */
const TRUTH: Record<string, string[]> = {
  "modelcontextprotocol/servers": ["everything", "fetch", "filesystem", "git", "memory", "sequentialthinking", "time"].map((name) => `src/${name}`),
  "anthropics/skills": [
    ...[
      "academy-guide", "algorithmic-art", "brand-guidelines", "canvas-design", "claude-api", "discernment-nudge", "doc-coauthoring", "docx", "frontend-design",
      "internal-comms", "mcp-builder", "pdf", "pptx", "skill-creator", "slack-gif-creator", "theme-factory", "web-artifacts-builder", "webapp-testing", "xlsx",
    ].map((name) => `skills/${name}`),
    "template",
  ],
};

const SUPPORT_DIR = /^(docs?|tests?|__tests__|examples?|assets|images|scripts|\.github|\.vscode|node_modules|vendor)$/i;

function parseArgs(argv: string[]): { out: string; plan: boolean; fetch: boolean } {
  const outIndex = argv.indexOf("--out");
  return { out: outIndex >= 0 && argv[outIndex + 1] ? argv[outIndex + 1]! : "docs/spikes/S2-extraction.md", plan: argv.includes("--plan"), fetch: argv.includes("--fetch") };
}

function cachePath(repo: string, file: string): string {
  return join(CACHE_DIR, repo.replace("/", "__"), file);
}

function readJson<T>(path: string): T | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : null;
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

interface RepoData {
  entries: TreeEntry[];
  truncated: boolean;
  files: Record<string, { text: string | null; isBinary: boolean }>;
}

type Reader = (paths: readonly string[]) => Promise<void>;

function readable(entry: TreeEntry | undefined): boolean {
  return entry !== undefined && (entry.size === undefined || entry.size <= MANIFEST_MAX_BYTES);
}

/** Same flow as T2 (sync/t2.ts): root workspace manifests, then the signal files of every segment. */
async function analyse(data: RepoData, read: Reader) {
  const blobs = data.entries.filter((entry) => entry.type === "blob");
  const byPath = new Map(blobs.map((blob) => [blob.path, blob]));
  const blobPaths = blobs.map((blob) => blob.path);
  const signalPaths = (dir: string): string[] => {
    const relative = blobs.filter((blob) => blob.path.startsWith(`${dir}/`)).map((blob) => blob.path.slice(dir.length + 1));
    return filesToRead(relative).map((path) => `${dir}/${path}`).filter((path) => readable(byPath.get(path)));
  };
  const need = async (paths: readonly string[]) => {
    const missing = paths.filter((path) => !(path in data.files));
    if (missing.length > 0) await read(missing);
  };

  const rootWorkspace = blobs.filter((blob) => !blob.path.includes("/") && WORKSPACE_FILES.some((name) => name.toLowerCase() === blob.path.toLowerCase()) && readable(blob)).map((blob) => blob.path);
  await need([...rootWorkspace, ...segment(blobPaths).flatMap((seg) => signalPaths(seg.path))]);
  const rootFiles = new Map<string, string>();
  for (const path of rootWorkspace) {
    const text = data.files[path]?.text;
    if (typeof text === "string") rootFiles.set(path, text);
  }
  const segments = segment(blobPaths, { workspaces: workspacePatterns(rootFiles) });
  await need(segments.flatMap((seg) => signalPaths(seg.path)));

  return segments.map((seg) => {
    const prefix = `${seg.path}/`;
    const paths = blobPaths.filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length));
    const files = new Map<string, string>();
    for (const [path, file] of Object.entries(data.files)) if (path.startsWith(prefix) && !file.isBinary && typeof file.text === "string") files.set(path.slice(prefix.length), file.text);
    const detection = detectKind({ files, paths }, BUILTIN_DETECTORS);
    return { path: seg.path, reason: seg.reason, kind: detection.kind as CapabilityKind, signals: detection.signals };
  });
}

async function fetchRepo(target: Target, source: ReturnType<typeof createGitHubSource>): Promise<void> {
  const [owner, name] = target.repo.split("/") as [string, string];
  const ref: RepoRef = { nodeId: "", owner, name };
  // Top-up: a cached repository only reads the files a changed heuristic now asks for (no new tree call).
  const cachedTree = readJson<{ entries: TreeEntry[]; truncated: boolean }>(cachePath(target.repo, "tree.json"));
  const cachedFiles = readJson<RepoData["files"]>(cachePath(target.repo, "files.json"));
  let data: RepoData;
  if (cachedTree && cachedFiles) {
    data = { entries: cachedTree.entries, truncated: cachedTree.truncated, files: cachedFiles };
  } else {
    const tree = await source.listTree(ref, "HEAD");
    if (tree.notModified) throw new Error("unexpected 304");
    data = { entries: tree.entries, truncated: tree.truncated, files: {} };
    writeJson(cachePath(target.repo, "tree.json"), { entries: data.entries, truncated: data.truncated });
  }
  const read: Reader = async (paths) => {
    for (let i = 0; i < paths.length; i += PATHS_PER_CALL) {
      const files: FileContent[] = await source.readFiles([{ repo: ref, rev: "HEAD", paths: paths.slice(i, i + PATHS_PER_CALL) }]);
      for (const file of files) data.files[file.path] = { text: file.text, isBinary: file.isBinary };
    }
  };
  await analyse(data, read);
  writeJson(cachePath(target.repo, "files.json"), data.files);
  console.error(`${target.repo}: ${data.entries.length} tree entries, ${Object.keys(data.files).length} files read`);
}

function loadCached(target: Target): RepoData {
  const tree = readJson<{ entries: TreeEntry[]; truncated: boolean }>(cachePath(target.repo, "tree.json"));
  const files = readJson<RepoData["files"]>(cachePath(target.repo, "files.json"));
  if (!tree || !files) throw new Error(`no cache for ${target.repo}; run with --fetch first`);
  return { entries: tree.entries, truncated: tree.truncated, files };
}

interface Row {
  target: Target;
  data: RepoData;
  found: Awaited<ReturnType<typeof analyse>>;
  truth: string[] | null;
}

function pct(n: number, d: number): string {
  return d === 0 ? "n/a" : `${((n / d) * 100).toFixed(0)}% (${n}/${d})`;
}

function histogram(kinds: string[]): string {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([kind, n]) => `${kind} ${n}`).join(", ") || "none";
}

function metrics(row: Row) {
  const found = new Set(row.found.map((seg) => seg.path));
  const truth = new Set(row.truth ?? []);
  const hit = [...found].filter((path) => truth.has(path));
  const support = [...found].filter((path) => path.split("/").some((part) => SUPPORT_DIR.test(part)));
  return {
    hit: hit.length,
    precision: pct(hit.length, found.size),
    coverage: row.truth ? pct(hit.length, truth.size) : "no truth",
    extra: [...found].filter((path) => !truth.has(path)),
    missed: [...truth].filter((path) => !found.has(path)),
    support,
  };
}

function render(rows: Row[], detail: boolean): string {
  const lines: string[] = [];
  for (const row of rows) {
    const m = metrics(row);
    const hidden = row.target.private && !detail;
    lines.push(`### ${hidden ? "Author's toolkit (private repository)" : row.target.repo}`, "", `Role: ${row.target.role}. Tree entries: ${row.data.entries.length}${row.data.truncated ? " (truncated)" : ""}.`, "");
    lines.push("| Measure | Result |", "|---|---|");
    lines.push(`| Capabilities found | ${row.found.length} |`, `| Expected (truth) | ${row.truth?.length ?? "n/a"} |`);
    lines.push(`| Precision | ${m.precision} |`, `| Coverage | ${m.coverage} |`, `| Support folders as capability | ${m.support.length} |`);
    lines.push(`| Kinds found | ${histogram(row.found.map((seg) => seg.kind))} |`, "");
    if (hidden) {
      lines.push(`Extra (found, not in truth): ${m.extra.length}. Missed (in truth, not found): ${m.missed.length}. Names stay in eval/local/s2-detail.md.`, "");
      continue;
    }
    lines.push("| Path | Reason | Kind | Signals | In truth |", "|---|---|---|---|---|");
    const truth = new Set(row.truth ?? []);
    for (const seg of row.found) lines.push(`| \`${seg.path}\` | ${seg.reason} | ${seg.kind} | ${seg.signals.join(", ")} | ${row.truth ? (truth.has(seg.path) ? "yes" : "NO") : "-"} |`);
    if (m.missed.length > 0) lines.push("", `Missed: ${m.missed.map((p) => `\`${p}\``).join(", ")}.`);
    lines.push("");
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.plan) {
    for (const target of TARGETS) console.log(`${target.repo}  1 tree (REST) + 1-2 GraphQL reads (root workspace manifests + signal files of segments, ${PATHS_PER_CALL} paths per call)`);
    return;
  }
  if (args.fetch) {
    const credential = await ghCredentialProvider({}).get();
    if (!credential) throw new Error("not signed in: run `gh auth login`");
    const source = createGitHubSource(createGitHubClient({ token: credential.token }));
    for (const target of TARGETS) await fetchRepo(target, source);
    const usage = source.usage();
    console.error(`calls: ${usage.apiCalls}, graphql cost: ${usage.graphqlCost}`);
    return;
  }
  const authorTruth = readJson<Record<string, string[]>>(TRUTH_FILE) ?? {};
  const rows: Row[] = [];
  for (const target of TARGETS) {
    const data = loadCached(target);
    const found = await analyse(data, async () => {
      throw new Error("cache miss (a heuristic now asks for a file that was not read); rerun with --fetch (it reads only the missing files)");
    });
    rows.push({ target, data, found, truth: target.truth ?? TRUTH[target.repo] ?? authorTruth[target.repo] ?? null });
  }
  mkdirSync(dirname(DETAIL_FILE), { recursive: true });
  writeFileSync(DETAIL_FILE, `# S2 detail (local, not versioned)\n\n${render(rows, true)}\n`);
  const out = join(ROOT, args.out);
  mkdirSync(dirname(out), { recursive: true });
  const notesFile = join(ROOT, "scripts", "spikes", "s2-report-notes.md");
  const notes = existsSync(notesFile) ? readFileSync(notesFile, "utf8") : "";
  writeFileSync(out, `# Spike S2: extraction on real toolkits (TK-012)\n\n${notes.replace(/\r\n/g, "\n")}\n## Results (generated by scripts/spikes/s2-extraction.ts)\n\n${render(rows, false)}\n`);
  console.error(`wrote ${args.out}`);
}

await main();
