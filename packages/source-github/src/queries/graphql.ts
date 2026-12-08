/**
 * Named GraphQL operations used by the GitHub source (decided in spike S1, ADR-004).
 * The fake GitHub (TK-004) answers them by operation name, so keep the names stable.
 */

/** Fields every rate-limited query asks for; the sync budget reads `cost` from here. */
const RATE_LIMIT = `rateLimit { cost remaining resetAt limit used }`;

/**
 * Repository fields for a T1 card. `$withReadme` controls whether the README text
 * comes along (the OIDs always do, so L2 can tell whether anything changed).
 */
export const REPO_FIELDS_FRAGMENT = `fragment RepoFields on Repository {
  id
  nameWithOwner
  name
  owner { login }
  url
  description
  homepageUrl
  isPrivate
  isFork
  isArchived
  isTemplate
  isEmpty
  pushedAt
  updatedAt
  stargazerCount
  forkCount
  primaryLanguage { name }
  languages(first: 5, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
  repositoryTopics(first: 10) { nodes { topic { name } } }
  licenseInfo { spdxId name }
  latestRelease { tagName publishedAt }
  parent { id nameWithOwner defaultBranchRef { name } }
  defaultBranchRef { name target { oid } }
  readme: object(expression: "HEAD:README.md") { ...ReadmeBlob }
  readmeLower: object(expression: "HEAD:readme.md") { ...ReadmeBlob }
}

fragment ReadmeBlob on GitObject {
  oid
  ... on Blob { byteSize isBinary isTruncated text @include(if: $withReadme) }
}`;

/**
 * L0, cheap detection: counts plus the first page of stars (newest first) and of
 * owned repositories (most recently pushed first). Nothing changed → stop here.
 */
export const DETECT_CHANGES_QUERY = `query DetectChanges($first: Int!) {
  viewer {
    login
    starredRepositories(first: $first, orderBy: { field: STARRED_AT, direction: DESC }) {
      totalCount
      edges { starredAt node { id nameWithOwner isPrivate pushedAt updatedAt } }
    }
    repositories(first: $first, ownerAffiliations: [OWNER], orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes { id nameWithOwner isPrivate pushedAt updatedAt defaultBranchRef { target { oid } } }
    }
  }
  ${RATE_LIMIT}
}`;

/** L1, stars: paginated newest first; incremental runs stop at the first known star. */
export const RECONCILE_STARRED_QUERY = `query ReconcileStarred($first: Int!, $after: String, $withReadme: Boolean!) {
  viewer {
    starredRepositories(first: $first, after: $after, orderBy: { field: STARRED_AT, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      edges { starredAt node { ...RepoFields } }
    }
  }
  ${RATE_LIMIT}
}

${REPO_FIELDS_FRAGMENT}`;

/** L1, owned repositories: paginated by most recent push; incremental runs stop at `pushedAt ≤ last sync`. */
export const RECONCILE_OWNED_QUERY = `query ReconcileOwned($first: Int!, $after: String, $withReadme: Boolean!) {
  viewer {
    repositories(first: $first, after: $after, ownerAffiliations: [OWNER], orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes { ...RepoFields }
    }
  }
  ${RATE_LIMIT}
}

${REPO_FIELDS_FRAGMENT}`;

export interface FileReadRequest {
  owner: string;
  name: string;
  /** Git revision expression prefix, e.g. `HEAD` or a commit OID. */
  rev: string;
  paths: readonly string[];
}

export interface BuiltQuery {
  operationName: string;
  query: string;
  variables: Record<string, string>;
}

/**
 * L3: reads many files from many repositories in one call, with aliases
 * `r<i>` per repository and `f<j>` per file. Values travel as variables, never
 * interpolated, so a path cannot change the document.
 */
export function buildReadFilesQuery(requests: readonly FileReadRequest[]): BuiltQuery {
  const declarations: string[] = [];
  const selections: string[] = [];
  const variables: Record<string, string> = {};
  requests.forEach((request, i) => {
    declarations.push(`$o${i}: String!`, `$n${i}: String!`);
    variables[`o${i}`] = request.owner;
    variables[`n${i}`] = request.name;
    const files = request.paths.map((path, j) => {
      declarations.push(`$e${i}_${j}: String!`);
      variables[`e${i}_${j}`] = `${request.rev}:${path}`;
      return `f${j}: object(expression: $e${i}_${j}) { oid ... on Blob { byteSize isBinary isTruncated text } }`;
    });
    selections.push(`r${i}: repository(owner: $o${i}, name: $n${i}) { ${files.join(" ")} }`);
  });
  const query = `query ReadFiles(${declarations.join(", ")}) {\n  ${selections.join("\n  ")}\n  ${RATE_LIMIT}\n}`;
  return { operationName: "ReadFiles", query, variables };
}

export const GRAPHQL_OPERATIONS = ["DetectChanges", "ReconcileStarred", "ReconcileOwned", "ReadFiles"] as const;
export type GraphQLOperationName = (typeof GRAPHQL_OPERATIONS)[number];
