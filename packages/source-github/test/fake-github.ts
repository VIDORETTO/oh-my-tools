import { createHash } from "node:crypto";

/**
 * In-memory GitHub: the seam of every sync test. Plugged in as the `fetch` of
 * `createGitHubClient`, it answers the operations decided in S1 (ADR-004) by
 * GraphQL operation name and REST route, in the format recorded in
 * fixtures/recorded/public, counts calls and cost, mutates state between runs
 * and injects failures.
 */

export interface FakeRepoInit {
  /** Defaults to a deterministic id derived from the first full name. */
  nodeId?: string;
  description?: string | null;
  homepage?: string | null;
  isPrivate?: boolean;
  isArchived?: boolean;
  isTemplate?: boolean;
  /** Makes the repository a fork of `parent`, `aheadBy` commits ahead of it. */
  fork?: { parent: string; aheadBy: number; behindBy?: number };
  topics?: string[];
  /** Name → bytes, largest first. */
  languages?: Record<string, number>;
  license?: { spdxId: string | null; name: string } | null;
  latestRelease?: { tagName: string; publishedAt: string } | null;
  stars?: number;
  forks?: number;
  /** README.md content; `null` for none. */
  readme?: string | null;
  /** Other files at HEAD, path → text. */
  files?: Record<string, string>;
  defaultBranch?: string;
}

interface FakeRepo {
  nodeId: string;
  owner: string;
  name: string;
  description: string | null;
  homepage: string | null;
  isPrivate: boolean;
  isArchived: boolean;
  isTemplate: boolean;
  fork: { parent: string; aheadBy: number; behindBy: number } | null;
  topics: string[];
  languages: Record<string, number>;
  license: { spdxId: string | null; name: string } | null;
  latestRelease: { tagName: string; publishedAt: string } | null;
  stars: number;
  forks: number;
  files: Record<string, string>;
  defaultBranch: string;
  headOid: string;
  pushedAt: string;
  updatedAt: string;
  deleted: boolean;
}

export interface FakeCall {
  kind: "graphql" | "rest";
  /** Operation name or `METHOD /route`. */
  name: string;
  status: number;
}

interface PendingFailure {
  status: number;
  headers: Record<string, string>;
  body?: string;
}

const API = "https://api.github.com";
const sha1 = (text: string) => createHash("sha1").update(text).digest("hex");

export class FakeGitHub {
  readonly viewer: string;
  readonly calls: FakeCall[] = [];
  /** Sum of `rateLimit.cost` returned so far. */
  cost = 0;
  private readonly repos = new Map<string, FakeRepo>();
  /** Newest first. */
  private stars: { nodeId: string; starredAt: string }[] = [];
  private tick = 0;
  private failures: PendingFailure[] = [];
  private readonly failuresAt = new Map<number, PendingFailure>();

  constructor(viewer = "ana") {
    this.viewer = viewer;
  }

  /** Number of HTTP requests answered, failures included. */
  get apiCalls(): number {
    return this.calls.length;
  }

  /* ---------------- state ---------------- */

  private now(): string {
    this.tick++;
    return new Date(Date.UTC(2026, 0, 1, 0, 0, this.tick)).toISOString().replace(".000Z", "Z");
  }

  private find(fullName: string): FakeRepo {
    const [owner, name] = fullName.split("/");
    for (const repo of this.repos.values()) {
      if (!repo.deleted && repo.owner.toLowerCase() === owner?.toLowerCase() && repo.name.toLowerCase() === name?.toLowerCase()) return repo;
    }
    throw new Error(`FakeGitHub: no repository ${fullName}`);
  }

  private computeHead(repo: FakeRepo): string {
    return sha1(`${repo.nodeId}:${this.tick}:${JSON.stringify(repo.files)}`);
  }

  /** Creates a repository; it is the viewer's own when `owner/` is the viewer. */
  addRepo(fullName: string, init: FakeRepoInit = {}): string {
    const [owner, name] = fullName.split("/") as [string, string];
    const at = this.now();
    const files = { ...(init.files ?? {}) };
    if (init.readme !== null) files["README.md"] = init.readme ?? `# ${name}\n\n${init.description ?? `The ${name} project.`}\n`;
    const repo: FakeRepo = {
      nodeId: init.nodeId ?? `R_${sha1(`${fullName}:${this.repos.size}`).slice(0, 12)}`,
      owner,
      name,
      description: init.description === undefined ? `The ${name} project.` : init.description,
      homepage: init.homepage ?? null,
      isPrivate: init.isPrivate ?? false,
      isArchived: init.isArchived ?? false,
      isTemplate: init.isTemplate ?? false,
      fork: init.fork ? { behindBy: 0, ...init.fork } : null,
      topics: init.topics ?? [],
      languages: init.languages ?? { TypeScript: 1000 },
      license: init.license === undefined ? { spdxId: "MIT", name: "MIT License" } : init.license,
      latestRelease: init.latestRelease ?? null,
      stars: init.stars ?? 0,
      forks: init.forks ?? 0,
      files,
      defaultBranch: init.defaultBranch ?? "main",
      headOid: "",
      pushedAt: at,
      updatedAt: at,
      deleted: false,
    };
    repo.headOid = this.computeHead(repo);
    this.repos.set(repo.nodeId, repo);
    return repo.nodeId;
  }

  /** Stars a repository (created on the fly, owned by someone else, when unknown). */
  star(fullName: string, init: FakeRepoInit = {}): void {
    let repo: FakeRepo;
    try {
      repo = this.find(fullName);
    } catch {
      repo = this.repos.get(this.addRepo(fullName, init))!;
    }
    this.stars = this.stars.filter((s) => s.nodeId !== repo.nodeId);
    this.stars.unshift({ nodeId: repo.nodeId, starredAt: this.now() });
  }

  unstar(fullName: string): void {
    const repo = this.find(fullName);
    this.stars = this.stars.filter((s) => s.nodeId !== repo.nodeId);
  }

  /** Renames in place; `to` may be `name` or `owner/name` with the same owner. */
  rename(fullName: string, to: string): void {
    const repo = this.find(fullName);
    repo.name = to.includes("/") ? to.split("/")[1]! : to;
    repo.updatedAt = this.now();
  }

  transfer(fullName: string, newOwner: string): void {
    const repo = this.find(fullName);
    repo.owner = newOwner;
    repo.updatedAt = this.now();
  }

  archive(fullName: string): void {
    const repo = this.find(fullName);
    repo.isArchived = true;
    repo.updatedAt = this.now();
  }

  delete(fullName: string): void {
    const repo = this.find(fullName);
    repo.deleted = true;
    this.stars = this.stars.filter((s) => s.nodeId !== repo.nodeId);
  }

  setReadme(fullName: string, text: string | null): void {
    this.push(fullName, { "README.md": text });
  }

  /** New commit on the default branch: changes files (`null` deletes), head OID and `pushedAt`. */
  push(fullName: string, files: Record<string, string | null> = {}): void {
    const repo = this.find(fullName);
    for (const [path, text] of Object.entries(files)) {
      if (text === null) delete repo.files[path];
      else repo.files[path] = text;
    }
    repo.pushedAt = this.now();
    repo.updatedAt = repo.pushedAt;
    repo.headOid = this.computeHead(repo);
  }

  /** The next request answers with this status (and headers) instead of its result; `body` replaces the JSON message (e.g. an HTML error page). */
  failNext(status: number, headers: Record<string, string> = {}, body?: string): void {
    this.failures.push({ status, headers, ...(body === undefined ? {} : { body }) });
  }

  /** Request number `call` (1-based, counting every request answered) fails with this status instead. */
  failAt(call: number, status: number, headers: Record<string, string> = {}, body?: string): void {
    this.failuresAt.set(call, { status, headers, ...(body === undefined ? {} : { body }) });
  }

  /* ---------------- HTTP ---------------- */

  readonly fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers);

    if (method === "POST" && url.pathname === "/graphql") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { query: string; variables?: Record<string, unknown> };
      const name = /^\s*query\s+(\w+)/.exec(body.query)?.[1] ?? "anonymous";
      return this.answer("graphql", name, () => this.graphql(name, body.variables ?? {}));
    }
    const route = this.routeOf(method, url.pathname);
    return this.answer("rest", route.name, () => route.handle(url, headers));
  };

  private answer(kind: FakeCall["kind"], name: string, handle: () => Response): Response {
    const failure = this.failuresAt.get(this.calls.length + 1) ?? this.failures.shift();
    this.failuresAt.delete(this.calls.length + 1);
    if (failure) {
      this.calls.push({ kind, name, status: failure.status });
      if (failure.body !== undefined) return new Response(failure.body, { status: failure.status, headers: { "content-type": "text/html; charset=utf-8", ...failure.headers } });
      return json({ message: `FakeGitHub: injected ${failure.status}` }, failure.status, failure.headers);
    }
    const response = handle();
    this.calls.push({ kind, name, status: response.status });
    return response;
  }

  private routeOf(method: string, path: string): { name: string; handle: (url: URL, headers: Headers) => Response } {
    const tree = /^\/repos\/([^/]+)\/([^/]+)\/git\/trees\/([^/]+)$/.exec(path);
    if (method === "GET" && tree) return { name: "GET /repos/{owner}/{repo}/git/trees/{tree_sha}", handle: (url, headers) => this.tree(`${tree[1]}/${tree[2]}`, tree[3]!, url, headers) };
    const compare = /^\/repos\/([^/]+)\/([^/]+)\/compare\/(.+)$/.exec(path);
    if (method === "GET" && compare) return { name: "GET /repos/{owner}/{repo}/compare/{basehead}", handle: () => this.compare(`${compare[1]}/${compare[2]}`) };
    if (method === "GET" && path === "/user") return { name: "GET /user", handle: () => json({ login: this.viewer }, 200, { "x-oauth-scopes": "" }) };
    if (method === "GET" && path === "/rate_limit") return { name: "GET /rate_limit", handle: () => json({ resources: { core: { limit: 5000, remaining: 5000, reset: 0, used: 0 } } }) };
    return { name: `${method} ${path}`, handle: () => json({ message: "Not Found" }, 404) };
  }

  /* ---------------- GraphQL ---------------- */

  private rateLimit() {
    this.cost += 1;
    return { cost: 1, remaining: 5000 - this.cost, resetAt: "2026-01-01T01:00:00Z", limit: 5000, used: this.cost };
  }

  private live(): FakeRepo[] {
    return [...this.repos.values()].filter((r) => !r.deleted);
  }

  private owned(): FakeRepo[] {
    return this.live()
      .filter((r) => r.owner === this.viewer)
      .sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0));
  }

  private starred(): { repo: FakeRepo; starredAt: string }[] {
    return this.stars.map((s) => ({ repo: this.repos.get(s.nodeId)!, starredAt: s.starredAt })).filter((s) => !s.repo.deleted);
  }

  private graphql(name: string, variables: Record<string, unknown>): Response {
    switch (name) {
      case "DetectChanges": {
        const first = Number(variables.first ?? 1);
        const stars = this.starred();
        const owned = this.owned();
        return json({
          data: {
            viewer: {
              login: this.viewer,
              starredRepositories: {
                totalCount: stars.length,
                edges: stars.slice(0, first).map((s) => ({ starredAt: s.starredAt, node: { id: s.repo.nodeId, nameWithOwner: full(s.repo), isPrivate: s.repo.isPrivate, pushedAt: s.repo.pushedAt, updatedAt: s.repo.updatedAt } })),
              },
              repositories: {
                totalCount: owned.length,
                nodes: owned.slice(0, first).map((r) => ({ id: r.nodeId, nameWithOwner: full(r), isPrivate: r.isPrivate, pushedAt: r.pushedAt, updatedAt: r.updatedAt, defaultBranchRef: { target: { oid: r.headOid } } })),
              },
            },
            rateLimit: this.rateLimit(),
          },
        });
      }
      case "ReconcileStarred":
      case "ReconcileOwned": {
        const first = Number(variables.first ?? 50);
        const offset = typeof variables.after === "string" ? Number(Buffer.from(variables.after, "base64").toString("utf8").replace("cursor:", "")) : 0;
        const withReadme = variables.withReadme === true;
        const all = name === "ReconcileStarred" ? this.starred() : this.owned().map((repo) => ({ repo, starredAt: "" }));
        const slice = all.slice(offset, offset + first);
        const end = offset + slice.length;
        const pageInfo = { hasNextPage: end < all.length, endCursor: slice.length ? Buffer.from(`cursor:${end}`).toString("base64") : null };
        const connection =
          name === "ReconcileStarred"
            ? { totalCount: all.length, pageInfo, edges: slice.map((s) => ({ starredAt: s.starredAt, node: this.repoNode(s.repo, withReadme) })) }
            : { totalCount: all.length, pageInfo, nodes: slice.map((s) => this.repoNode(s.repo, withReadme)) };
        return json({ data: { viewer: name === "ReconcileStarred" ? { starredRepositories: connection } : { repositories: connection }, rateLimit: this.rateLimit() } });
      }
      case "ReadFiles": {
        const data: Record<string, unknown> = {};
        for (let i = 0; `o${i}` in variables; i++) {
          let repo: FakeRepo | undefined;
          try {
            repo = this.find(`${String(variables[`o${i}`])}/${String(variables[`n${i}`])}`);
          } catch {
            repo = undefined;
          }
          if (!repo) {
            data[`r${i}`] = null;
            continue;
          }
          const files: Record<string, unknown> = {};
          for (let j = 0; `e${i}_${j}` in variables; j++) {
            const path = String(variables[`e${i}_${j}`]).replace(/^[^:]*:/, "");
            files[`f${j}`] = this.blob(repo, path, true);
          }
          data[`r${i}`] = files;
        }
        return json({ data: { ...data, rateLimit: this.rateLimit() } });
      }
      default:
        return json({ errors: [{ message: `FakeGitHub: unknown operation ${name}` }] }, 400);
    }
  }

  private blob(repo: FakeRepo, path: string, withText: boolean) {
    const text = repo.files[path];
    if (text === undefined) return null;
    const blob = { oid: sha1(`blob:${text}`), byteSize: Buffer.byteLength(text), isBinary: false, isTruncated: false };
    return withText ? { ...blob, text } : blob;
  }

  private repoNode(repo: FakeRepo, withReadme: boolean) {
    const parent = repo.fork ? this.find(repo.fork.parent) : null;
    const languages = Object.entries(repo.languages).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      id: repo.nodeId,
      nameWithOwner: full(repo),
      name: repo.name,
      owner: { login: repo.owner },
      url: `https://github.com/${full(repo)}`,
      description: repo.description,
      homepageUrl: repo.homepage,
      isPrivate: repo.isPrivate,
      isFork: repo.fork !== null,
      isArchived: repo.isArchived,
      isTemplate: repo.isTemplate,
      isEmpty: Object.keys(repo.files).length === 0,
      pushedAt: repo.pushedAt,
      updatedAt: repo.updatedAt,
      stargazerCount: repo.stars,
      forkCount: repo.forks,
      primaryLanguage: languages[0] ? { name: languages[0][0] } : null,
      languages: { edges: languages.map(([name, size]) => ({ size, node: { name } })) },
      repositoryTopics: { nodes: repo.topics.slice(0, 10).map((name) => ({ topic: { name } })) },
      licenseInfo: repo.license,
      latestRelease: repo.latestRelease,
      parent: parent ? { id: parent.nodeId, nameWithOwner: full(parent), defaultBranchRef: { name: parent.defaultBranch } } : null,
      defaultBranchRef: { name: repo.defaultBranch, target: { oid: repo.headOid } },
      readme: this.blob(repo, "README.md", withReadme),
      readmeLower: this.blob(repo, "readme.md", withReadme),
    };
  }

  /* ---------------- REST ---------------- */

  private tree(fullName: string, sha: string, url: URL, headers: Headers): Response {
    const repo = this.find(fullName);
    const paths = Object.keys(repo.files).sort();
    const dirs = new Set<string>();
    for (const path of paths) {
      const parts = path.split("/");
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
    }
    const recursive = url.searchParams.get("recursive") !== null;
    const entries = [
      ...[...dirs].map((path) => ({ path, mode: "040000", type: "tree", sha: sha1(`tree:${path}:${repo.headOid}`), url: `${API}/repos/${fullName}/git/trees/${path}` })),
      ...paths.map((path) => ({ path, mode: "100644", type: "blob", sha: sha1(`blob:${repo.files[path]}`), size: Buffer.byteLength(repo.files[path]!), url: `${API}/repos/${fullName}/git/blobs/${path}` })),
    ]
      .filter((entry) => recursive || !entry.path.includes("/"))
      .sort((a, b) => a.path.localeCompare(b.path));
    const etag = `W/"${sha1(`${sha}:${JSON.stringify(entries)}`)}"`;
    if (headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { etag } });
    return json({ sha, url: `${API}/repos/${fullName}/git/trees/${sha}`, tree: entries, truncated: false }, 200, { etag });
  }

  private compare(fullName: string): Response {
    const repo = this.find(fullName);
    const aheadBy = repo.fork?.aheadBy ?? 0;
    const behindBy = repo.fork?.behindBy ?? 0;
    const status = aheadBy > 0 && behindBy > 0 ? "diverged" : aheadBy > 0 ? "ahead" : behindBy > 0 ? "behind" : "identical";
    return json({ status, ahead_by: aheadBy, behind_by: behindBy, total_commits: aheadBy, commits: [], files: [] });
  }
}

function full(repo: FakeRepo): string {
  return `${repo.owner}/${repo.name}`;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "x-ratelimit-limit": "5000", "x-ratelimit-remaining": "4999", ...headers },
  });
}
