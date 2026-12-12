/**
 * Contract between the sync engine and a source (GitHub today; others implement it
 * too, AC-045). Levels follow ADR-004: detect (L0), reconcile (L1), listTree (L2),
 * readFiles (L3), plus the fork comparison used by the fork policy.
 */

export type RepoRelation = "owned" | "starred";

export interface RepoRef {
  /** Stable source identifier (GitHub `node_id`). */
  nodeId: string;
  owner: string;
  name: string;
}

export interface SourceRepo extends RepoRef {
  fullName: string;
  url: string;
  description: string | null;
  homepage: string | null;
  isPrivate: boolean;
  isFork: boolean;
  isArchived: boolean;
  isTemplate: boolean;
  isEmpty: boolean;
  pushedAt: string | null;
  updatedAt: string | null;
  stars: number;
  forks: number;
  primaryLanguage: string | null;
  /** Largest first. */
  languages: string[];
  topics: string[];
  /** SPDX id, or the license name when GitHub has no SPDX id. */
  license: string | null;
  latestRelease: { tag: string; publishedAt: string | null } | null;
  defaultBranch: string | null;
  headOid: string | null;
  readme: { oid: string; text: string | null } | null;
  parent: { nodeId: string; fullName: string; defaultBranch: string | null } | null;
  /** Set on starred pages. */
  starredAt?: string;
}

export interface RepoPage {
  items: SourceRepo[];
  totalCount: number;
  /** Cursor for the next page; `null` on the last page. */
  nextCursor: string | null;
}

/** L0: what the cheapest call tells about the account. */
export interface ChangeHint {
  starredTotal: number;
  ownedTotal: number;
  newestStar: { nodeId: string; starredAt: string } | null;
  newestOwned: { nodeId: string; pushedAt: string | null; updatedAt: string | null; headOid: string | null } | null;
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
}

export type TreeResult =
  | { notModified: true }
  | { notModified: false; etag: string | null; truncated: boolean; entries: TreeEntry[] };

export interface FileRequest {
  repo: RepoRef;
  /** Revision, e.g. `HEAD` or a commit OID. */
  rev: string;
  paths: readonly string[];
}

export interface FileContent {
  repo: RepoRef;
  path: string;
  /** `null` when the file does not exist at that revision. */
  oid: string | null;
  text: string | null;
  byteSize: number;
  isBinary: boolean;
}

/** Calls and cost so far, counted by the adapter itself (OT-003). */
export interface SourceUsage {
  apiCalls: number;
  /** Sum of GraphQL `rateLimit.cost`. */
  graphqlCost: number;
  /** Last quota the source reported, if any (`omt status`, FR-011). */
  rate?: { remaining: number; limit: number; resetAt: string | null };
}

export interface SourceAdapter {
  /** Source id stored with every repository, e.g. `github`. */
  readonly id: string;
  detect(): Promise<ChangeHint>;
  reconcile(relation: RepoRelation, cursor: string | null): Promise<RepoPage>;
  listTree(repo: RepoRef, oid: string, etag?: string): Promise<TreeResult>;
  readFiles(requests: readonly FileRequest[]): Promise<FileContent[]>;
  /** Commits the fork has that its parent's default branch does not. */
  forkAheadBy(repo: SourceRepo): Promise<number>;
  usage(): SourceUsage;
}
