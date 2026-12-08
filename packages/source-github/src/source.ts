import {
  OmtError,
  type ChangeHint,
  type FileContent,
  type FileRequest,
  type RepoPage,
  type RepoRef,
  type RepoRelation,
  type SourceAdapter,
  type SourceRepo,
  type SourceUsage,
  type TreeResult,
} from "@oh-my-tools/core";
import type { GitHubClient } from "./client.ts";
import {
  COMPARE_ROUTE,
  DETECT_CHANGES_QUERY,
  RECONCILE_OWNED_QUERY,
  RECONCILE_STARRED_QUERY,
  TREE_PARAMS,
  TREE_ROUTE,
  buildReadFilesQuery,
  forkBasehead,
} from "./queries/index.ts";

/** L1 page size decided in ADR-004 (100 failed on the author's account; 50 costs 1 point). */
export const RECONCILE_PAGE_SIZE = 50;

interface RateLimit {
  cost: number;
  remaining?: number;
  limit?: number;
  resetAt?: string;
}

interface Blob {
  oid: string;
  byteSize?: number;
  isBinary?: boolean;
  text?: string | null;
}

/** `RepoFields` as GitHub returns it (see queries/graphql.ts and fixtures/recorded/public). */
export interface RepoNode {
  id: string;
  nameWithOwner: string;
  name: string;
  owner: { login: string };
  url: string;
  description: string | null;
  homepageUrl: string | null;
  isPrivate: boolean;
  isFork: boolean;
  isArchived: boolean;
  isTemplate: boolean;
  isEmpty: boolean;
  pushedAt: string | null;
  updatedAt: string | null;
  stargazerCount: number;
  forkCount: number;
  primaryLanguage: { name: string } | null;
  languages: { edges: { size: number; node: { name: string } }[] } | null;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  licenseInfo: { spdxId: string | null; name: string } | null;
  latestRelease: { tagName: string; publishedAt: string | null } | null;
  parent: { id: string; nameWithOwner: string; defaultBranchRef: { name: string } | null } | null;
  defaultBranchRef: { name: string; target: { oid: string } | null } | null;
  readme: Blob | null;
  readmeLower: Blob | null;
}

interface Connection<T> {
  totalCount: number;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes?: T[];
  edges?: { starredAt: string; node: T }[];
}

export function toSourceRepo(node: RepoNode, starredAt?: string): SourceRepo {
  const readme = node.readme ?? node.readmeLower;
  const license = node.licenseInfo ? (node.licenseInfo.spdxId && node.licenseInfo.spdxId !== "NOASSERTION" ? node.licenseInfo.spdxId : node.licenseInfo.name) : null;
  return {
    nodeId: node.id,
    owner: node.owner.login,
    name: node.name,
    fullName: node.nameWithOwner,
    url: node.url,
    description: node.description,
    homepage: node.homepageUrl || null,
    isPrivate: node.isPrivate,
    isFork: node.isFork,
    isArchived: node.isArchived,
    isTemplate: node.isTemplate,
    isEmpty: node.isEmpty,
    pushedAt: node.pushedAt,
    updatedAt: node.updatedAt,
    stars: node.stargazerCount,
    forks: node.forkCount,
    primaryLanguage: node.primaryLanguage?.name ?? null,
    languages: (node.languages?.edges ?? []).map((edge) => edge.node.name),
    topics: node.repositoryTopics.nodes.map((n) => n.topic.name),
    license,
    latestRelease: node.latestRelease ? { tag: node.latestRelease.tagName, publishedAt: node.latestRelease.publishedAt } : null,
    defaultBranch: node.defaultBranchRef?.name ?? null,
    headOid: node.defaultBranchRef?.target?.oid ?? null,
    readme: readme ? { oid: readme.oid, text: typeof readme.text === "string" && readme.isBinary !== true ? readme.text : null } : null,
    parent: node.parent ? { nodeId: node.parent.id, fullName: node.parent.nameWithOwner, defaultBranch: node.parent.defaultBranchRef?.name ?? null } : null,
    ...(starredAt === undefined ? {} : { starredAt }),
  };
}

function sourceError(error: unknown, what: string): unknown {
  if (error instanceof OmtError) return error;
  const status = (error as { status?: unknown }).status;
  if (status === 401) {
    return new OmtError("auth_failed", "GitHub rejected the credential. Run `gh auth login` again, or `omt auth login --with-token`.", { hint: "gh auth login", cause: error });
  }
  return new OmtError("source_failed", `GitHub request failed while ${what} (${status === undefined ? "network error" : `HTTP ${String(status)}`}).`, { cause: error });
}

/** GitHub implementation of `SourceAdapter`, read-only by construction (uses `createGitHubClient`). */
export function createGitHubSource(client: GitHubClient): SourceAdapter {
  const usage: SourceUsage = { apiCalls: 0, graphqlCost: 0 };
  client.hook.before("request", () => {
    usage.apiCalls++;
  });

  async function graphql<T extends { rateLimit: RateLimit }>(query: string, variables: Record<string, unknown>, what: string): Promise<T> {
    try {
      const data = await client.graphql<T>(query, variables);
      usage.graphqlCost += data.rateLimit.cost;
      const { remaining, limit, resetAt } = data.rateLimit;
      if (typeof remaining === "number" && typeof limit === "number") usage.rate = { remaining, limit, resetAt: resetAt ?? null };
      return data;
    } catch (error) {
      throw sourceError(error, what);
    }
  }

  return {
    id: "github",

    async detect(): Promise<ChangeHint> {
      const data = await graphql<{
        viewer: {
          starredRepositories: { totalCount: number; edges: { starredAt: string; node: { id: string } }[] };
          repositories: { totalCount: number; nodes: { id: string; pushedAt: string | null; updatedAt: string | null; defaultBranchRef: { target: { oid: string } | null } | null }[] };
        };
        rateLimit: RateLimit;
      }>(DETECT_CHANGES_QUERY, { first: 1 }, "checking for changes");
      const star = data.viewer.starredRepositories.edges[0];
      const own = data.viewer.repositories.nodes[0];
      return {
        starredTotal: data.viewer.starredRepositories.totalCount,
        ownedTotal: data.viewer.repositories.totalCount,
        newestStar: star ? { nodeId: star.node.id, starredAt: star.starredAt } : null,
        newestOwned: own ? { nodeId: own.id, pushedAt: own.pushedAt, updatedAt: own.updatedAt, headOid: own.defaultBranchRef?.target?.oid ?? null } : null,
      };
    },

    async reconcile(relation: RepoRelation, cursor: string | null): Promise<RepoPage> {
      const variables = { first: RECONCILE_PAGE_SIZE, after: cursor, withReadme: true };
      if (relation === "starred") {
        const data = await graphql<{ viewer: { starredRepositories: Connection<RepoNode> }; rateLimit: RateLimit }>(RECONCILE_STARRED_QUERY, variables, "listing starred repositories");
        const connection = data.viewer.starredRepositories;
        return {
          items: (connection.edges ?? []).map((edge) => toSourceRepo(edge.node, edge.starredAt)),
          totalCount: connection.totalCount,
          nextCursor: connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null,
        };
      }
      const data = await graphql<{ viewer: { repositories: Connection<RepoNode> }; rateLimit: RateLimit }>(RECONCILE_OWNED_QUERY, variables, "listing your repositories");
      const connection = data.viewer.repositories;
      return {
        items: (connection.nodes ?? []).map((node) => toSourceRepo(node)),
        totalCount: connection.totalCount,
        nextCursor: connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null,
      };
    },

    async listTree(repo: RepoRef, oid: string, etag?: string): Promise<TreeResult> {
      try {
        const response = await client.request(TREE_ROUTE, {
          owner: repo.owner,
          repo: repo.name,
          tree_sha: oid,
          ...TREE_PARAMS,
          ...(etag === undefined ? {} : { headers: { "if-none-match": etag } }),
        });
        return {
          notModified: false,
          etag: response.headers.etag ?? null,
          truncated: response.data.truncated,
          entries: response.data.tree
            .filter((entry) => entry.path !== undefined && entry.sha !== undefined)
            .map((entry) => ({
              path: entry.path!,
              type: entry.type as "blob" | "tree" | "commit",
              sha: entry.sha!,
              ...(entry.size === undefined ? {} : { size: entry.size }),
            })),
        };
      } catch (error) {
        if ((error as { status?: unknown }).status === 304) return { notModified: true };
        throw sourceError(error, "reading a file tree");
      }
    },

    async readFiles(requests: readonly FileRequest[]): Promise<FileContent[]> {
      if (requests.length === 0) return [];
      const built = buildReadFilesQuery(requests.map((r) => ({ owner: r.repo.owner, name: r.repo.name, rev: r.rev, paths: r.paths })));
      const data = await graphql<Record<string, Record<string, Blob | null> | null> & { rateLimit: RateLimit }>(built.query, built.variables, "reading files");
      return requests.flatMap((request, i) =>
        request.paths.map((path, j) => {
          const blob = data[`r${i}`]?.[`f${j}`] ?? null;
          return {
            repo: request.repo,
            path,
            oid: blob?.oid ?? null,
            text: blob && blob.isBinary !== true && typeof blob.text === "string" ? blob.text : null,
            byteSize: blob?.byteSize ?? 0,
            isBinary: blob?.isBinary === true,
          };
        }),
      );
    },

    async forkAheadBy(repo: SourceRepo): Promise<number> {
      if (!repo.parent || !repo.parent.defaultBranch || !repo.defaultBranch) return 0;
      const parentOwner = repo.parent.fullName.split("/")[0]!;
      try {
        const response = await client.request(COMPARE_ROUTE, {
          owner: repo.owner,
          repo: repo.name,
          basehead: forkBasehead(parentOwner, repo.parent.defaultBranch, repo.defaultBranch),
          per_page: 1,
        });
        return response.data.ahead_by;
      } catch (error) {
        throw sourceError(error, `comparing the fork ${repo.fullName} with its parent`);
      }
    },

    usage: () => ({ ...usage }),
  };
}
