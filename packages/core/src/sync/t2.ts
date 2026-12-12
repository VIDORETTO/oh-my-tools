import { createHash } from "node:crypto";
import type { CapabilityOrigin } from "../catalog.ts";
import { publicId } from "../extract/card.ts";
import { BUILTIN_DETECTORS, detectKind, filesToRead, frontmatter, packageJson, pyproject, type CapabilityKind, type Detector } from "../extract/detectors/index.ts";
import { readmeForCard, type CardReadme } from "../extract/readme.ts";
import { sanitizeInline } from "../extract/sanitize.ts";
import { segment, WORKSPACE_FILES, workspacePatterns, type Segment } from "../extract/segment.ts";
import { deriveUsage, type CapabilityUsage } from "../extract/usage.ts";
import type { FileContent, RepoRef, SourceAdapter, TreeEntry } from "../sources/adapter.ts";
import type { CapabilityWrite, CatalogRepo, T2Pending } from "../store/catalog-repo.ts";

/**
 * T2 extraction (FR-014, FR-010, ADR-004 L2/L3) for the toolkit and owned
 * repositories: tree at the head commit, segmentation into subcapabilities,
 * detectors on their manifests. Each capability carries the fingerprint of its
 * own blobs; on a new commit only capabilities whose fingerprint changed are
 * read and rebuilt, the others keep their card and `card_sha` (AC-025).
 */

/** Bumped when detectors or the card change, so every T2 card is rebuilt once (2: `usage`, TK-011; 3: SKILL.md markers and nested-skills kits, TK-012; 4: README summary skips navigation-only paragraphs). Stored per repository (FD-014). */
export const T2_VERSION = 4;
/** Flag of capabilities extracted from a tree the API truncated. */
export const T2_PARTIAL = "t2_partial";
/** Manifests above this size are not read (plan, "Tamanhos"); READMEs are truncated by sections instead. */
export const MANIFEST_MAX_BYTES = 256 * 1024;
const README_MAX_BYTES = 1024 * 1024;
/** Paths per `readFiles` call. */
const PATHS_PER_CALL = 50;
const README_FILE = /^readme(\.(md|markdown|txt))?$/i;

export interface T2Card {
  name: string;
  path: string;
  kind: CapabilityKind;
  /** Name declared in a manifest or SKILL.md frontmatter, when any. */
  manifestName: string | null;
  description: string | null;
  signals: string[];
  readme: CardReadme | null;
  /** Install and run commands derived from the manifests, each with `file@sha` evidence (FR-022). */
  usage: CapabilityUsage;
  provenance: { source: string; tier: "T2"; filesKey: string; partial: boolean; observedAt: string };
}

export interface T2Result {
  /** Repositories whose tree was listed. */
  repositories: number;
  /** Capabilities read and rebuilt. */
  extracted: number;
  /** Capabilities kept as they were. */
  kept: number;
}

export interface T2Options {
  now: string;
  detectors?: readonly Detector[];
}

export async function extractT2(source: SourceAdapter, catalog: CatalogRepo, options: T2Options): Promise<T2Result> {
  catalog.clearIneligibleT2(source.id);
  const result: T2Result = { repositories: 0, extracted: 0, kept: 0 };
  for (const pending of catalog.listT2Pending(source.id, T2_VERSION)) {
    const repo = await extractRepository(source, catalog, pending, options);
    result.repositories++;
    result.extracted += repo.extracted;
    result.kept += repo.kept;
  }
  return result;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Blob fingerprint of one capability directory; includes the extractor version and the partial mark. */
export function filesKey(blobs: readonly TreeEntry[], dir: string, partial: boolean): string {
  const prefix = `${dir}/`;
  const lines = blobs
    .filter((blob) => blob.path.startsWith(prefix))
    .map((blob) => `${blob.path.slice(prefix.length)}\u{0}${blob.sha}`)
    .sort();
  return sha256(JSON.stringify({ v: T2_VERSION, partial, lines }));
}

async function readAll(source: SourceAdapter, repo: RepoRef, rev: string, paths: readonly string[]): Promise<Map<string, FileContent>> {
  const out = new Map<string, FileContent>();
  for (let i = 0; i < paths.length; i += PATHS_PER_CALL) {
    const files = await source.readFiles([{ repo, rev, paths: paths.slice(i, i + PATHS_PER_CALL) }]);
    for (const file of files) out.set(file.path, file);
  }
  return out;
}

function readable(entry: TreeEntry): boolean {
  const limit = README_FILE.test(entry.path.slice(entry.path.lastIndexOf("/") + 1)) ? README_MAX_BYTES : MANIFEST_MAX_BYTES;
  return entry.size === undefined || entry.size <= limit;
}

async function extractRepository(source: SourceAdapter, catalog: CatalogRepo, pending: T2Pending, options: T2Options): Promise<{ extracted: number; kept: number }> {
  const ref: RepoRef = { nodeId: pending.nodeId, owner: pending.owner, name: pending.name };
  const stored = catalog.listT2Keys(pending.nodeId);
  // The ETag only short-circuits when the stored cards come from the current extractor version.
  const tree = await source.listTree(ref, pending.headOid, pending.t2Version === T2_VERSION ? (pending.treeEtag ?? undefined) : undefined);
  if (tree.notModified) {
    catalog.writeT2(pending.nodeId, { headOid: pending.headOid, treeEtag: pending.treeEtag, version: T2_VERSION, cards: [], keep: [...stored.keys()], now: options.now });
    return { extracted: 0, kept: stored.size };
  }

  const blobs = tree.entries.filter((entry) => entry.type === "blob");
  const byPath = new Map(blobs.map((blob) => [blob.path, blob]));
  const partial = tree.truncated;
  const detectors = options.detectors ?? BUILTIN_DETECTORS;

  const plan = (segments: readonly Segment[]) =>
    segments.map((seg) => ({ seg, key: filesKey(blobs, seg.path, partial) })).filter(({ seg, key }) => stored.get(seg.path) !== key);
  const signalPaths = (seg: Segment): string[] => {
    const relative = blobs.filter((blob) => blob.path.startsWith(`${seg.path}/`)).map((blob) => blob.path.slice(seg.path.length + 1));
    return filesToRead(relative, detectors)
      .map((path) => `${seg.path}/${path}`)
      .filter((path) => readable(byPath.get(path)!));
  };

  // One read for the root workspace manifests and the files of structural capabilities that changed.
  const blobPaths = blobs.map((blob) => blob.path);
  const rootWorkspace = blobs.filter((blob) => !blob.path.includes("/") && WORKSPACE_FILES.some((name) => name.toLowerCase() === blob.path.toLowerCase()) && readable(blob));
  const structural = plan(segment(blobPaths));
  const contents = await readAll(source, ref, pending.headOid, [...rootWorkspace.map((blob) => blob.path), ...structural.flatMap(({ seg }) => signalPaths(seg))]);

  const rootFiles = new Map<string, string>();
  for (const blob of rootWorkspace) {
    const text = contents.get(blob.path)?.text;
    if (typeof text === "string") rootFiles.set(blob.path, text);
  }
  const segments = segment(blobPaths, { workspaces: workspacePatterns(rootFiles) });
  const changed = plan(segments);
  const missing = changed.flatMap(({ seg }) => signalPaths(seg)).filter((path) => !contents.has(path));
  for (const [path, file] of await readAll(source, ref, pending.headOid, missing)) contents.set(path, file);

  const cards = changed.map(({ seg, key }) => buildT2Card(seg, blobs, contents, { sourceId: source.id, fullName: pending.fullName, origin: pending.origin, key, partial, now: options.now, detectors }));
  const keep = segments.filter((seg) => !changed.some((c) => c.seg.path === seg.path)).map((seg) => seg.path);
  catalog.writeT2(pending.nodeId, { headOid: pending.headOid, treeEtag: tree.etag, version: T2_VERSION, cards, keep, now: options.now });
  return { extracted: cards.length, kept: keep.length };
}

interface CardContext {
  sourceId: string;
  fullName: string;
  origin: CapabilityOrigin;
  key: string;
  partial: boolean;
  now: string;
  detectors: readonly Detector[];
}

function buildT2Card(seg: Segment, blobs: readonly TreeEntry[], contents: ReadonlyMap<string, FileContent>, ctx: CardContext): CapabilityWrite {
  const prefix = `${seg.path}/`;
  const own = blobs.filter((blob) => blob.path.startsWith(prefix));
  const paths = own.map((blob) => blob.path.slice(prefix.length));
  const shas = new Map(own.map((blob) => [blob.path.slice(prefix.length), blob.sha]));
  const files = new Map<string, string>();
  for (const [path, file] of contents) {
    // Binary files are ignored (spec, "Limits").
    if (path.startsWith(prefix) && !file.isBinary && typeof file.text === "string") files.set(path.slice(prefix.length), file.text);
  }
  const detection = detectKind({ files, paths }, ctx.detectors);

  // Every third-party text reaches the card through sanitize() (FR-018).
  const flags = new Set<string>();
  const inline = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const result = sanitizeInline(value);
    for (const flag of result.flags) flags.add(flag);
    return result.text;
  };
  const skill = [...files].find(([path]) => path.toLowerCase() === "skill.md")?.[1];
  const meta = skill === undefined ? null : frontmatter(skill);
  const context = { files, paths };
  const pkg = packageJson(context);
  const py = pyproject(context);
  const project = (py?.["project"] ?? null) as Record<string, unknown> | null;
  const description = inline(meta?.["description"]) ?? inline(pkg?.["description"]) ?? inline(project?.["description"]);
  const manifestName = inline(meta?.["name"]) ?? inline(pkg?.["name"]) ?? inline(project?.["name"]);

  let readme: CardReadme | null = null;
  const readmeText = [...files].find(([path]) => README_FILE.test(path))?.[1];
  if (readmeText !== undefined) {
    const extracted = readmeForCard(readmeText);
    for (const flag of extracted.flags) flags.add(flag);
    readme = extracted.readme;
  }
  if (ctx.partial) flags.add(T2_PARTIAL);

  const name = seg.path.slice(seg.path.lastIndexOf("/") + 1);
  const card: T2Card = {
    name,
    path: seg.path,
    kind: detection.kind,
    manifestName,
    description,
    signals: detection.signals,
    readme,
    usage: deriveUsage(files, (file) => shas.get(file)),
    provenance: { source: ctx.sourceId, tier: "T2", filesKey: ctx.key, partial: ctx.partial, observedAt: ctx.now },
  };
  const { observedAt: _ignored, ...stableProvenance } = card.provenance;
  const cardSha = sha256(JSON.stringify({ ...card, provenance: stableProvenance, origin: ctx.origin }));
  return { id: publicId(ctx.sourceId, ctx.fullName, seg.path), path: seg.path, kind: detection.kind, name, origin: ctx.origin, tier: "T2", flags: [...flags], card, cardSha };
}
