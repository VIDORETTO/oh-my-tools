/**
 * Spike S1 (TK-002): real cost of the GitHub sync levels on the author's account.
 * Read-only: every request goes through createGitHubClient (TK-003 guard).
 *
 *   npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md
 *   npx tsx scripts/spikes/s1-github-cost.ts --plan     # prints the planned calls, no network
 *
 * Versioned outputs hold only aggregates and public repositories. Raw responses
 * (which may name private repositories) go to fixtures/recorded/private/ (git-ignored).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { createGitHubClient, type GitHubClient } from "../../packages/source-github/src/client.ts";
import { ghCredentialProvider } from "../../packages/source-github/src/credentials/index.ts";
import {
  COMPARE_ROUTE,
  DETECT_CHANGES_QUERY,
  RECONCILE_OWNED_QUERY,
  RECONCILE_STARRED_QUERY,
  TREE_PARAMS,
  TREE_ROUTE,
  buildReadFilesQuery,
  forkBasehead,
} from "../../packages/source-github/src/queries/index.ts";

const ROOT = process.cwd();
const PUBLIC_DIR = join(ROOT, "fixtures", "recorded", "public");
const PRIVATE_DIR = join(ROOT, "fixtures", "recorded", "private");
const FIXTURE_LOGIN = "fixture-user";
const L0_REPEATS = 3;
const README_PAGE_SIZES = [100, 50, 25] as const;
const PROJECTION_REPOS = 2000;

interface RateLimit {
  cost: number;
  remaining: number;
  resetAt: string;
  limit: number;
  used: number;
}

interface Measured<T> {
  data: T;
  ms: number;
}

interface CallRecord {
  level: string;
  name: string;
  ms: number;
  cost?: number;
  remaining?: number;
  status?: number;
  note?: string;
}

const PLAN = [
  `L0  DetectChanges(first: 1)  x${L0_REPEATS}               GraphQL  (counts + 1st page of stars and owned repos + rateLimit)`,
  "L1  ReconcileStarred(first: 100, withReadme: false)  all pages   GraphQL",
  "L1  ReconcileOwned(first: 100, withReadme: false)    all pages   GraphQL",
  `L1  ReconcileStarred(first: ${README_PAGE_SIZES.join(" → ")}, withReadme: true)  1st page, stop at the first size that works`,
  "L1  ReconcileStarred + ReconcileOwned (withReadme: true) all pages at the size that worked",
  "L2  GET /rate_limit (free) → GET git/trees/{head}?recursive=1 → same with If-None-Match x2 → GET /rate_limit",
  "L3  ReadFiles: README.md + package.json of the same public repository (1 call)",
  "Fork  GET compare/{parent}:{branch}...{branch} for one public owned fork, if any (0–1 call)",
];

function parseArgs(argv: string[]): { out: string; plan: boolean } {
  const outIndex = argv.indexOf("--out");
  return {
    out: outIndex >= 0 && argv[outIndex + 1] ? argv[outIndex + 1]! : "docs/spikes/S1-github-sync.md",
    plan: argv.includes("--plan"),
  };
}

async function timed<T>(fn: () => Promise<T>): Promise<Measured<T>> {
  const start = performance.now();
  const data = await fn();
  return { data, ms: Math.round(performance.now() - start) };
}

function writeJson(dir: string, file: string, value: unknown): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
}

/* ---------- shapes we read from the responses ---------- */

interface RepoNode {
  id: string;
  nameWithOwner: string;
  name: string;
  owner: { login: string };
  isPrivate: boolean;
  isFork: boolean;
  isEmpty: boolean;
  parent: { nameWithOwner: string; defaultBranchRef: { name: string } | null } | null;
  defaultBranchRef: { name: string; target: { oid: string } } | null;
  readme: { oid: string; byteSize?: number; text?: string } | null;
  readmeLower: { oid: string; byteSize?: number; text?: string } | null;
  [key: string]: unknown;
}

interface StarredPage {
  viewer: {
    starredRepositories: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: { starredAt: string; node: RepoNode }[];
    };
  };
  rateLimit: RateLimit;
}

interface OwnedPage {
  viewer: {
    repositories: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: RepoNode[];
    };
  };
  rateLimit: RateLimit;
}

interface DetectResult {
  viewer: {
    login: string;
    starredRepositories: { totalCount: number; edges: { starredAt: string; node: { isPrivate: boolean } }[] };
    repositories: { totalCount: number; nodes: { isPrivate: boolean }[] };
  };
  rateLimit: RateLimit;
}

/* ---------- public fixture sanitizing ---------- */

function anonymize<T>(value: T, login: string): T {
  const pattern = new RegExp(login.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return JSON.parse(JSON.stringify(value).replace(pattern, FIXTURE_LOGIN)) as T;
}

function trimReadme(node: RepoNode, login: string): RepoNode {
  const own = node.owner.login.toLowerCase() === login.toLowerCase();
  const trim = (blob: RepoNode["readme"]): RepoNode["readme"] => {
    if (!blob || typeof blob.text !== "string") return blob;
    // The author's own README may carry personal data: keep the type, drop the content.
    return { ...blob, text: own ? "README text omitted from the public fixture." : blob.text.slice(0, 1500) };
  };
  return { ...node, readme: trim(node.readme), readmeLower: trim(node.readmeLower) };
}

/* ---------- measurements ---------- */

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.plan) {
    console.log("Planned calls (all read-only):\n" + PLAN.map((line) => `  ${line}`).join("\n"));
    return;
  }

  const credential = await ghCredentialProvider().get();
  if (!credential) throw new Error("No gh credential: run `gh auth login` first.");
  const client: GitHubClient = createGitHubClient({ token: credential.token });

  let httpRequests = 0;
  client.hook.before("request", () => {
    httpRequests++;
  });

  const calls: CallRecord[] = [];
  const startedAt = new Date().toISOString();

  async function gql<T extends { rateLimit: RateLimit }>(level: string, name: string, query: string, variables: Record<string, unknown>): Promise<Measured<T>> {
    const result = await timed(() => client.graphql<T>(query, variables));
    calls.push({ level, name, ms: result.ms, cost: result.data.rateLimit.cost, remaining: result.data.rateLimit.remaining });
    return result;
  }

  // L0 — detection, repeated with no change in between.
  let detect: DetectResult | undefined;
  for (let i = 0; i < L0_REPEATS; i++) {
    const r = await gql<DetectResult>("L0", `DetectChanges #${i + 1}`, DETECT_CHANGES_QUERY, { first: 1 });
    detect = r.data;
  }
  const login = detect!.viewer.login;
  const totals = { starred: detect!.viewer.starredRepositories.totalCount, owned: detect!.viewer.repositories.totalCount };
  writeJson(PRIVATE_DIR, "detect.json", detect);
  writeJson(PUBLIC_DIR, "detect.json", anonymize(
    {
      ...detect!,
      viewer: {
        ...detect!.viewer,
        starredRepositories: { ...detect!.viewer.starredRepositories, edges: detect!.viewer.starredRepositories.edges.filter((e) => !e.node.isPrivate) },
        repositories: { ...detect!.viewer.repositories, nodes: detect!.viewer.repositories.nodes.filter((n) => !n.isPrivate) },
      },
    },
    login,
  ));

  // L1 — full reconciliation.
  async function allStarred(level: string, first: number, withReadme: boolean): Promise<{ pages: StarredPage[]; error?: string }> {
    const pages: StarredPage[] = [];
    let after: string | null = null;
    do {
      try {
        const r: Measured<StarredPage> = await gql<StarredPage>(level, `ReconcileStarred(first: ${first}, withReadme: ${withReadme})`, RECONCILE_STARRED_QUERY, { first, after, withReadme });
        pages.push(r.data);
        after = r.data.viewer.starredRepositories.pageInfo.hasNextPage ? r.data.viewer.starredRepositories.pageInfo.endCursor : null;
      } catch (error) {
        const message = error instanceof Error ? error.message.split("\n")[0]! : String(error);
        calls.push({ level, name: `ReconcileStarred(first: ${first}, withReadme: ${withReadme})`, ms: 0, note: `error: ${message}` });
        return { pages, error: message };
      }
    } while (after);
    return { pages };
  }

  async function allOwned(level: string, first: number, withReadme: boolean): Promise<OwnedPage[]> {
    const pages: OwnedPage[] = [];
    let after: string | null = null;
    do {
      const r: Measured<OwnedPage> = await gql<OwnedPage>(level, `ReconcileOwned(first: ${first}, withReadme: ${withReadme})`, RECONCILE_OWNED_QUERY, { first, after, withReadme });
      pages.push(r.data);
      after = r.data.viewer.repositories.pageInfo.hasNextPage ? r.data.viewer.repositories.pageInfo.endCursor : null;
    } while (after);
    return pages;
  }

  const l1Plain = { starred: await allStarred("L1 (no README)", 100, false), owned: await allOwned("L1 (no README)", 100, false) };

  // Largest viable page size with README text: probe the first page only.
  const probes: { size: number; ok: boolean; ms: number; cost?: number; error?: string }[] = [];
  let readmeSize: number | undefined;
  for (const size of README_PAGE_SIZES) {
    try {
      const r = await gql<StarredPage>("L1 probe", `ReconcileStarred(first: ${size}, withReadme: true) page 1`, RECONCILE_STARRED_QUERY, { first: size, after: null, withReadme: true });
      probes.push({ size, ok: true, ms: r.ms, cost: r.data.rateLimit.cost });
      readmeSize = size;
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0]! : String(error);
      probes.push({ size, ok: false, ms: 0, error: message });
      calls.push({ level: "L1 probe", name: `ReconcileStarred(first: ${size}, withReadme: true) page 1`, ms: 0, note: `error: ${message}` });
    }
  }

  const l1Readme = readmeSize === undefined
    ? undefined
    : { starred: await allStarred("L1 (README)", readmeSize, true), owned: await allOwned("L1 (README)", readmeSize, true) };

  const ownedNodes = (l1Readme?.owned ?? l1Plain.owned).flatMap((p) => p.viewer.repositories.nodes);
  const starredEdges = (l1Readme?.starred.pages ?? l1Plain.starred.pages).flatMap((p) => p.viewer.starredRepositories.edges);
  writeJson(PRIVATE_DIR, "reconcile-owned.json", l1Readme?.owned ?? l1Plain.owned);
  writeJson(PRIVATE_DIR, "reconcile-starred.json", l1Readme?.starred.pages ?? l1Plain.starred.pages);

  const firstOwned = (l1Readme?.owned ?? l1Plain.owned)[0]!;
  writeJson(PUBLIC_DIR, "reconcile-owned.json", anonymize({
    ...firstOwned,
    viewer: { repositories: { ...firstOwned.viewer.repositories, nodes: ownedNodes.filter((n) => !n.isPrivate).slice(0, 5).map((n) => trimReadme(n, login)) } },
  }, login));
  const firstStarred = (l1Readme?.starred.pages ?? l1Plain.starred.pages)[0]!;
  writeJson(PUBLIC_DIR, "reconcile-starred.json", anonymize({
    ...firstStarred,
    viewer: { starredRepositories: { ...firstStarred.viewer.starredRepositories, edges: starredEdges.filter((e) => !e.node.isPrivate).slice(0, 5).map((e) => ({ ...e, node: trimReadme(e.node, login) })) } },
  }, login));

  const readmeBytes = [...ownedNodes, ...starredEdges.map((e) => e.node)]
    .map((n) => (n.readme ?? n.readmeLower)?.byteSize)
    .filter((size): size is number => typeof size === "number");
  const missingReadme = [...ownedNodes, ...starredEdges.map((e) => e.node)].filter((n) => !n.readme && !n.readmeLower).length;
  const privateCounts = { owned: ownedNodes.filter((n) => n.isPrivate).length, starred: starredEdges.filter((e) => e.node.isPrivate).length };

  // L2 — conditional tree request on one public owned repository (or a public star).
  const target =
    ownedNodes.find((n) => !n.isPrivate && !n.isFork && !n.isEmpty && n.defaultBranchRef) ??
    starredEdges.map((e) => e.node).find((n) => !n.isPrivate && !n.isEmpty && n.defaultBranchRef);
  const conditional: { step: string; status: number; ms: number; remaining: string | undefined; etag?: string | undefined; entries?: number; truncated?: boolean }[] = [];
  let restBefore: number | undefined;
  let restAfter: number | undefined;
  if (target) {
    const [owner, repo] = target.nameWithOwner.split("/") as [string, string];
    const treeSha = target.defaultBranchRef!.target.oid;
    restBefore = (await client.request("GET /rate_limit")).data.resources.core.remaining;
    const first = await timed(() => client.request(TREE_ROUTE, { owner, repo, tree_sha: treeSha, ...TREE_PARAMS }));
    const etag = first.data.headers.etag;
    conditional.push({ step: "GET tree", status: first.data.status, ms: first.ms, remaining: first.data.headers["x-ratelimit-remaining"], etag, entries: first.data.data.tree.length, truncated: first.data.data.truncated });
    calls.push({ level: "L2", name: "GET git/trees (no ETag)", ms: first.ms, status: first.data.status });
    writeJson(PUBLIC_DIR, "tree.json", anonymize({
      request: { route: TREE_ROUTE, params: TREE_PARAMS },
      status: first.data.status,
      headers: { etag, "x-ratelimit-limit": first.data.headers["x-ratelimit-limit"], "x-ratelimit-remaining": first.data.headers["x-ratelimit-remaining"] },
      data: { ...first.data.data, tree: first.data.data.tree.slice(0, 40) },
    }, login));
    for (let i = 1; i <= 2; i++) {
      const start = performance.now();
      let status: number;
      let remaining: string | undefined;
      try {
        const again = await client.request(TREE_ROUTE, { owner, repo, tree_sha: treeSha, ...TREE_PARAMS, headers: { "if-none-match": etag ?? "" } });
        status = again.status;
        remaining = again.headers["x-ratelimit-remaining"];
      } catch (error) {
        const e = error as { status?: number; response?: { headers?: Record<string, string> } };
        if (e.status !== 304) throw error;
        status = 304;
        remaining = e.response?.headers?.["x-ratelimit-remaining"];
      }
      const ms = Math.round(performance.now() - start);
      conditional.push({ step: `GET tree + If-None-Match #${i}`, status, ms, remaining });
      calls.push({ level: "L2", name: `GET git/trees (If-None-Match #${i})`, ms, status });
      if (i === 1) writeJson(PUBLIC_DIR, "tree-not-modified.json", { request: { route: TREE_ROUTE, headers: ["if-none-match"] }, status, headers: { "x-ratelimit-remaining": remaining } });
    }
    restAfter = (await client.request("GET /rate_limit")).data.resources.core.remaining;
  }

  // L3 — batched file read on the same public repository.
  let readFiles: { ms: number; cost: number } | undefined;
  if (target) {
    const built = buildReadFilesQuery([{ owner: target.owner.login, name: target.name, rev: "HEAD", paths: ["README.md", "package.json"] }]);
    const r = await gql<{ rateLimit: RateLimit } & Record<string, unknown>>("L3", "ReadFiles (1 repo, 2 files)", built.query, built.variables);
    readFiles = { ms: r.ms, cost: r.data.rateLimit.cost };
    const { r0 } = r.data as { r0?: { f0?: { text?: string } | null } };
    const sanitized = { ...r.data, r0: { ...(r0 ?? {}), f0: r0?.f0 ? { ...r0.f0, text: "README text omitted from the public fixture." } : null } };
    writeJson(PUBLIC_DIR, "read-files.json", anonymize({ request: { operationName: built.operationName, variables: built.variables }, data: sanitized }, login));
  }

  // Fork policy — compare one public owned fork with its parent.
  let compare: { ms: number; status: number; aheadBy: number; behindBy: number } | undefined;
  const fork = ownedNodes.find((n) => !n.isPrivate && n.isFork && n.parent?.defaultBranchRef && n.defaultBranchRef);
  if (fork) {
    const [owner, repo] = fork.nameWithOwner.split("/") as [string, string];
    const parentOwner = fork.parent!.nameWithOwner.split("/")[0]!;
    const r = await timed(() => client.request(COMPARE_ROUTE, { owner, repo, basehead: forkBasehead(parentOwner, fork.parent!.defaultBranchRef!.name, fork.defaultBranchRef!.name), per_page: 1 }));
    compare = { ms: r.ms, status: r.data.status, aheadBy: r.data.data.ahead_by, behindBy: r.data.data.behind_by };
    calls.push({ level: "Fork", name: "GET compare (per_page: 1)", ms: r.ms, status: r.data.status });
    writeJson(PUBLIC_DIR, "compare.json", anonymize({ request: { route: COMPARE_ROUTE }, status: r.data.status, data: { status: r.data.data.status, ahead_by: r.data.data.ahead_by, behind_by: r.data.data.behind_by, total_commits: r.data.data.total_commits } }, login));
  }

  writeJson(PRIVATE_DIR, "calls.json", calls);

  /* ---------- report ---------- */
  const sum = (records: CallRecord[], key: "ms" | "cost") => records.reduce((acc, c) => acc + (c[key] ?? 0), 0);
  const byLevel = (prefix: string) => calls.filter((c) => c.level === prefix);
  const l0 = byLevel("L0");
  const l1p = byLevel("L1 (no README)");
  const l1r = byLevel("L1 (README)");
  const perPage = (records: CallRecord[]) => (records.length === 0 ? 0 : sum(records, "cost") / records.length);
  const project = (records: CallRecord[], size: number) => {
    const pages = Math.ceil(PROJECTION_REPOS / size);
    return { pages, points: Math.ceil(pages * perPage(records)), seconds: records.length === 0 ? 0 : Math.round((pages * sum(records, "ms")) / records.length / 1000) };
  };
  const nodeVersion = process.version;
  const ghVersion = (() => {
    try {
      return execFileSync("gh", ["--version"], { encoding: "utf8" }).split("\n")[0]!.trim();
    } catch {
      return "unknown";
    }
  })();
  const pPlain = project(l1p, 100);
  const pReadme = readmeSize ? project(l1r, readmeSize) : undefined;
  const sortedReadme = [...readmeBytes].sort((a, b) => a - b);
  const pct = (p: number) => (sortedReadme.length === 0 ? 0 : sortedReadme[Math.min(sortedReadme.length - 1, Math.floor((p / 100) * sortedReadme.length))]!);
  const table = (records: CallRecord[]) =>
    ["| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |", "| --- | --- | ---: | ---: | ---: | ---: | --- |"]
      .concat(records.map((c) => `| ${c.level} | ${c.name} | ${c.ms} | ${c.cost ?? ""} | ${c.remaining ?? ""} | ${c.status ?? ""} | ${c.note ?? ""} |`))
      .join("\n");

  const report = `# S1 — Custo real da sincronização GitHub

> Gerado por \`scripts/spikes/s1-github-cost.ts\` (TK-002). Só leituras, pelo cliente somente-leitura do TK-003.
> Este arquivo é versionado: traz apenas números agregados, sem nomes de repositórios privados, login ou token.

## Ambiente

- Execução: ${startedAt}
- Node ${nodeVersion} (${process.platform} ${process.arch}); ${ghVersion}
- Credencial: \`gh auth token\` (fonte \`${credential.source}\`), nunca gravada
- Conta do autor: ${totals.owned} repositórios próprios (${privateCounts.owned} privados), ${totals.starred} estrelas (${privateCounts.starred} em repositórios privados)
- Requisições HTTP feitas: ${httpRequests} (inclui 2 \`GET /rate_limit\`, que não contam no limite)

## AC-020 — L0, detecção sem mudanças

Uma consulta \`DetectChanges(first: 1)\` traz \`totalCount\` de estrelas e de próprios, a primeira estrela por \`STARRED_AT DESC\`, o primeiro próprio por \`PUSHED_AT DESC\` e \`rateLimit\`. Repetida ${L0_REPEATS} vezes sem mudança entre elas.

${table(l0)}

Resultado: **1 chamada GraphQL por detecção**, custo real \`rateLimit.cost\` = ${[...new Set(l0.map((c) => c.cost))].join(", ")} ponto(s); média ${Math.round(sum(l0, "ms") / Math.max(1, l0.length))} ms. Limite do AC-020 (≤ 3 chamadas): cumprido.

## AC-011 — L1, reconciliação completa

### Sem o texto do README (OIDs incluídos)

${table(l1p)}

Total: ${l1p.length} chamadas, ${sum(l1p, "cost")} pontos, ${sum(l1p, "ms")} ms.${l1Plain.starred.error ? ` Erro: ${l1Plain.starred.error}` : ""}

### Tamanho de página viável com o texto do README

${["| first | ok | ms | cost | erro |", "| ---: | --- | ---: | ---: | --- |"].concat(probes.map((p) => `| ${p.size} | ${p.ok ? "sim" : "não"} | ${p.ms} | ${p.cost ?? ""} | ${p.error ?? ""} |`)).join("\n")}

${readmeSize ? `Maior página viável testada: **${readmeSize}**.` : "Nenhum tamanho testado funcionou com o texto do README."}

### Com o texto do README

${l1r.length ? table(l1r) : "Não executado (nenhum tamanho de página funcionou)."}

${l1r.length ? `Total: ${l1r.length} chamadas, ${sum(l1r, "cost")} pontos, ${sum(l1r, "ms")} ms.${l1Readme?.starred.error ? ` Erro: ${l1Readme.starred.error}` : ""}` : ""}

READMEs: ${readmeBytes.length} encontrados em \`HEAD:README.md\`/\`HEAD:readme.md\`, ${missingReadme} sem nenhum dos dois; tamanho p50 ${pct(50)} B, p90 ${pct(90)} B, máx ${sortedReadme.at(-1) ?? 0} B.

### Projeção para ~${PROJECTION_REPOS} repositórios

| Modo | Página | Chamadas | Pontos | Tempo estimado |
| --- | ---: | ---: | ---: | ---: |
| Sem README | 100 | ${pPlain.pages} | ${pPlain.points} | ${pPlain.seconds} s |
${pReadme ? `| Com README | ${readmeSize} | ${pReadme.pages} | ${pReadme.points} | ${pReadme.seconds} s |` : "| Com README | — | — | — | — |"}

Base: custo médio e tempo médio por página medidos acima, multiplicados pelo número de páginas.

## Requisição condicional (L2, árvore REST)

${target ? `Repositório público ${target.isPrivate ? "" : "(próprio ou estrela)"}; \`GET git/trees/{head}?recursive=1\` e a mesma chamada com \`If-None-Match\`.

| Passo | HTTP | ms | x-ratelimit-remaining | Entradas | truncated |
| --- | ---: | ---: | ---: | ---: | --- |
${conditional.map((c) => `| ${c.step} | ${c.status} | ${c.ms} | ${c.remaining ?? ""} | ${c.entries ?? ""} | ${c.truncated ?? ""} |`).join("\n")}

\`GET /rate_limit\` (core.remaining): antes ${restBefore}, depois ${restAfter} → consumo ${restBefore !== undefined && restAfter !== undefined ? restBefore - restAfter : "?"} para ${conditional.length} chamadas (${conditional.filter((c) => c.status === 304).length} com 304).` : "Não executado: nenhum repositório público com branch padrão."}

## L3 e forks

- \`ReadFiles\` (1 repositório, 2 arquivos): ${readFiles ? `${readFiles.ms} ms, custo ${readFiles.cost}` : "não executado"}.
- Compare de fork (\`ahead_by\`): ${compare ? `HTTP ${compare.status}, ${compare.ms} ms, ahead_by ${compare.aheadBy}, behind_by ${compare.behindBy}` : "não executado: nenhum fork público próprio"}.

## Todas as chamadas

${table(calls)}
`;

  mkdirSync(dirname(join(ROOT, args.out)), { recursive: true });
  writeFileSync(join(ROOT, args.out), report);
  console.log(`Report written to ${args.out}; ${httpRequests} HTTP requests.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
