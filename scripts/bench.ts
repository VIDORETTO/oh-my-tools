/**
 * Scale bench (TK-017; SC-002 to SC-004; decides ADR-003).
 *
 *   npm run bench [-- --repos 2000 --owned 600 --skills 5 --queries 300 --report docs/spikes/bench-F1.md]
 *
 * Builds a synthetic GitHub account in memory (FakeGitHub), syncs it into a temp data dir (never the real
 * one, never the repo) and measures: initial sync (T1 + T2, no LLM), unchanged incremental sync, and `find`
 * latency over ~5,000 capabilities in lexical and hybrid mode. Writes the report and exits 1 if a target fails.
 *
 * What the numbers include and exclude: the transport is the in-memory fake, so real network latency is out
 * (measured in TK-002 and TK-018). The client is the product's own (serial requests, rate-limit handling and
 * the read-only guard included), so the sync wall times are what the product does against a zero-latency GitHub.
 */
import { mkdtempSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { cpus, platform, release, arch, tmpdir, totalmem } from "node:os";
import { join, resolve, sep } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { createCatalog, MODELS_DIR, resolveDataDir, type Embedder, type SyncReport } from "../packages/core/src/index.ts";
import { createGitHubClient } from "../packages/source-github/src/client.ts";
import { createGitHubSource } from "../packages/source-github/src/source.ts";
import { createEmbedder, DEFAULT_MODEL } from "../packages/embeddings/src/index.ts";
import { buildAccount, buildQueries } from "./bench/data.ts";

const { values: args } = parseArgs({
  options: {
    repos: { type: "string", default: "2000" },
    owned: { type: "string", default: "600" },
    skills: { type: "string", default: "5" },
    queries: { type: "string", default: "300" },
    dim: { type: "string", default: "256" },
    report: { type: "string", default: "docs/spikes/bench-F1.md" },
    "no-report": { type: "boolean", default: false },
  },
});

const REPOS = Number(args.repos);
const TARGETS = { incrementalMs: 30_000, incrementalPoints: 50, t1Ms: 10 * 60_000, findP95Ms: 150 };

/* ---------------- helpers ---------------- */

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}
const ms = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1));
const sec = (n: number) => (n / 1000).toFixed(1);

/** Deterministic feature-hashing embedder: words and word bigrams hashed into `dim` buckets, L2-normalised. */
function hashEmbedder(dim: number): Embedder {
  const hash = (text: string) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  return {
    model: `bench-hash-${dim}`,
    async embed(texts) {
      return texts.map((text) => {
        const vector = new Float32Array(dim);
        const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
        for (let i = 0; i < words.length; i++) {
          const h = hash(words[i]!);
          vector[h % dim]! += h & 0x100 ? 1 : -1;
          if (i > 0) {
            const b = hash(`${words[i - 1]} ${words[i]}`);
            vector[b % dim]! += (b & 0x100 ? 1 : -1) * 0.5;
          }
        }
        let norm = 0;
        for (const v of vector) norm += v * v;
        norm = Math.sqrt(norm) || 1;
        for (let i = 0; i < dim; i++) vector[i]! /= norm;
        return vector;
      });
    },
  };
}

interface Latency {
  n: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  mean: number;
  nonEmpty: number;
}

async function measureFind(catalog: ReturnType<typeof createCatalog>, queries: string[]): Promise<Latency> {
  for (const goal of queries.slice(0, 5)) await catalog.find({ goal, limit: 10 }); // warm-up (statement cache, JIT)
  const times: number[] = [];
  let nonEmpty = 0;
  let mode = "";
  for (const goal of queries) {
    const start = performance.now();
    const result = await catalog.find({ goal, limit: 10 });
    times.push(performance.now() - start);
    mode = result.mode;
    if (result.items.length > 0) nonEmpty++;
  }
  void mode;
  const sorted = [...times].sort((a, b) => a - b);
  return { n: times.length, p50: percentile(sorted, 50), p95: percentile(sorted, 95), p99: percentile(sorted, 99), max: sorted.at(-1)!, mean: times.reduce((a, b) => a + b, 0) / times.length, nonEmpty };
}

/* ---------------- run ---------------- */

const realDataDir = resolve(resolveDataDir());
const workDir = mkdtempSync(join(tmpdir(), "omt-bench-"));
const dataDir = join(workDir, "data");
if (!resolve(dataDir).startsWith(resolve(tmpdir()) + sep) || resolve(dataDir).startsWith(realDataDir) || resolve(dataDir).startsWith(resolve(import.meta.dirname, ".."))) {
  throw new Error(`refusing to run: ${dataDir} is not an isolated temp dir`);
}

const machine = {
  cpu: `${cpus()[0]?.model.trim() ?? "unknown"} (${cpus().length} logical cores)`,
  ramGiB: (totalmem() / 1024 ** 3).toFixed(1),
  os: `${platform()} ${release()} ${arch()}`,
  node: process.version,
};
console.log(`bench: ${REPOS} repos, temp dir ${dataDir}`);
console.log(`machine: ${machine.cpu}, ${machine.ramGiB} GiB RAM, ${machine.os}, Node ${machine.node}`);

// Any request that is not the in-memory GitHub fake (an LLM call, say) would go through the global fetch: count and refuse it.
let foreignRequests = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (() => {
  foreignRequests++;
  throw new Error("bench: unexpected network request");
}) as typeof globalThis.fetch;

try {
  const t0 = performance.now();
  const account = buildAccount({ repositories: REPOS, owned: Number(args.owned), skillsPerOwned: Number(args.skills) });
  const generateMs = performance.now() - t0;
  const { fake } = account;
  // The product client as shipped: serial requests without the 1 s GraphQL spacing (FD-003, FD-020), rate limits per FD-013.
  const client = createGitHubClient({ token: "bench-token", fetch: fake.fetch });
  const source = createGitHubSource(client);
  const catalogOptions = { dataDir, sources: [source] };

  // ---- initial sync: T1 for every repository, T2 for the owned ones; resumed across budget stops like `omt sync` ----
  const initialCatalog = createCatalog({ ...catalogOptions, embedder: null });
  const runs: SyncReport[] = [];
  const initialStart = performance.now();
  for (let i = 0; i < 200; i++) {
    const report = await initialCatalog.sync();
    runs.push(report);
    if (report.complete && report.pending.length === 0) break;
  }
  const initialMs = performance.now() - initialStart;
  const initialCalls = fake.calls.length;
  const initialGraphql = fake.calls.filter((c) => c.kind === "graphql").length;
  const capabilityCount = runs.at(-1)!.capabilities;
  const initialPoints = runs.reduce((sum, r) => sum + r.graphqlCost, 0);
  console.log(`initial sync: ${runs.length} runs, ${sec(initialMs)} s, ${initialCalls} calls, ${initialPoints} points, ${capabilityCount} capabilities`);

  // ---- unchanged incremental sync (AC-020 at scale) ----
  const callsBefore = fake.calls.length;
  const graphqlBefore = fake.calls.filter((c) => c.kind === "graphql").length;
  const unchanged = await createCatalog({ ...catalogOptions, embedder: null }).sync();
  const unchangedCalls = fake.calls.length - callsBefore;
  const unchangedGraphql = fake.calls.filter((c) => c.kind === "graphql").length - graphqlBefore;
  console.log(`unchanged sync: ${sec(unchanged.durationMs)} s, ${unchangedCalls} calls, ${unchanged.graphqlCost} points, mode ${unchanged.mode}`);

  // ---- find latency ----
  const queries = buildQueries(Number(args.queries));
  const lexical = await measureFind(createCatalog({ dataDir, embedder: null }), queries);
  console.log(`find lexical p95 ${ms(lexical.p95)} ms`);

  const dim = Number(args.dim);
  const hash = hashEmbedder(dim);
  const hybridCatalog = createCatalog({ dataDir, embedder: hash });
  const indexStart = performance.now();
  const firstHybrid = await hybridCatalog.find({ goal: queries[0]!, limit: 10 }); // embeds every capability
  const hashIndexMs = performance.now() - indexStart;
  const hybrid = await measureFind(hybridCatalog, queries);
  console.log(`find hybrid (${dim}-d hash) p95 ${ms(hybrid.p95)} ms; indexing ${sec(hashIndexMs)} s (mode ${firstHybrid.mode})`);

  // ---- optional: the real model, only if already installed (never downloaded) ----
  const modelsDir = join(realDataDir, MODELS_DIR);
  let real: { loadMs: number; indexMs: number; latency: Latency; dim: number } | null = null;
  if (existsSync(join(modelsDir, DEFAULT_MODEL))) {
    const loadStart = performance.now();
    const embedder = await createEmbedder(DEFAULT_MODEL, { modelsDir }); // read-only use of the real models dir
    const loadMs = performance.now() - loadStart;
    if (embedder !== null) {
      const catalog = createCatalog({ dataDir, embedder });
      const start = performance.now();
      const first = await catalog.find({ goal: queries[0]!, limit: 10 });
      const indexMs = performance.now() - start;
      const latency = await measureFind(catalog, queries);
      const sample = (await embedder.embed(["probe"], "query"))[0]!;
      real = { loadMs, indexMs, latency, dim: sample.length };
      console.log(`find hybrid (${DEFAULT_MODEL}) p95 ${ms(latency.p95)} ms; indexing ${sec(indexMs)} s (mode ${first.mode})`);
    }
  }

  // ---- storage ----
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  const vectorRow = db.prepare("SELECT count(*) AS n, sum(length(data)) AS bytes FROM vectors WHERE model = ?").get(hash.model) as { n: number; bytes: number };
  db.close();
  const indexBytes = statSync(join(dataDir, "index.db")).size;
  const heapMiB = process.memoryUsage().rss / 1024 ** 2;

  /* ---------------- verdicts ---------------- */
  const checks = [
    { name: "Unchanged incremental sync, 2k repositories: wall time < 30 s", value: `${sec(unchanged.durationMs)} s`, ok: unchanged.durationMs < TARGETS.incrementalMs },
    { name: "Unchanged incremental sync: rate-limit points < 50", value: `${unchanged.graphqlCost} points`, ok: unchanged.graphqlCost < TARGETS.incrementalPoints },
    { name: "Initial sync (T1, plus T2 of owned repositories): < 10 min", value: `${sec(initialMs)} s (${runs.length} runs)`, ok: initialMs < TARGETS.t1Ms },
    { name: "Initial sync: zero LLM calls (no request outside the GitHub fake)", value: `${foreignRequests} foreign requests`, ok: foreignRequests === 0 },
    { name: `find p95 < 150 ms, lexical, ${capabilityCount} capabilities`, value: `${ms(lexical.p95)} ms`, ok: lexical.p95 < TARGETS.findP95Ms },
    { name: `find p95 < 150 ms, hybrid, ${dim}-d deterministic embedder`, value: `${ms(hybrid.p95)} ms`, ok: hybrid.p95 < TARGETS.findP95Ms },
    ...(real ? [{ name: `find p95 < 150 ms, hybrid, ${DEFAULT_MODEL} (${real.dim}-d)`, value: `${ms(real.latency.p95)} ms`, ok: real.latency.p95 < TARGETS.findP95Ms }] : []),
    { name: "Catalog size is about 5,000 capabilities (4,500 to 5,500)", value: `${capabilityCount}`, ok: capabilityCount >= 4500 && capabilityCount <= 5500 },
  ];
  const failed = checks.filter((c) => !c.ok);
  const summaryRows = checks;

  /* ---------------- report ---------------- */
  const latencyRow = (label: string, l: Latency) => `| ${label} | ${l.n} | ${ms(l.p50)} | ${ms(l.p95)} | ${ms(l.p99)} | ${ms(l.max)} | ${l.nonEmpty} |`;
  const report = `# Bench de escala F1 (TK-017)

Gerado por \`npm run bench\` (\`scripts/bench.ts\`) em ${new Date().toLocaleDateString("sv-SE")}. Dados sintéticos e fictícios; nada vai para o diretório de dados real nem para o repositório.

## Máquina

| Item | Valor |
|---|---|
| CPU | ${machine.cpu} |
| RAM | ${machine.ramGiB} GiB |
| SO | ${machine.os} |
| Node | ${machine.node} |

## Cenário

- ${REPOS} repositórios falsos (FakeGitHub, em memória): ${account.owned} próprios, ${account.starred} com estrela; READMEs e descrições em PT e EN a partir de 25 conceitos, 3 formas de abertura.
- Cada repositório próprio tem ${args.skills} skills (T2); resultado: **${capabilityCount} capacidades** (${REPOS} T1 + ${Number(args.owned) * Number(args.skills)} T2).
- ${queries.length} objetivos de busca em PT e EN, formas variadas, dois sem resultado esperado. A latência é por chamada \`catalog.find({ goal, limit: 10 })\`, abrindo o banco a cada chamada, como a CLI.
- Geração do cenário: ${sec(generateMs)} s (fora das medidas).

## O que as medidas incluem e excluem

- **Excluído:** latência de rede real (o transporte é o falso em memória). A rede real é medida no TK-002 e no TK-018.
- **Cliente:** o do produto, como entregue (\`createGitHubClient\`): uma requisição por vez, sem o espaçamento de 1 s do plugin de throttling entre consultas GraphQL (FD-003, FD-020), com espera de rate limit só até 60 s (FD-013). Nada é subtraído de nenhuma medida.
- Zero LLM: o \`fetch\` global foi trocado por um que falha e conta; qualquer chamada fora do falso (inclusive a um LLM) seria registrada. Resultado: ${foreignRequests} chamadas externas. Não há cliente de LLM no código do T1.
- O modo híbrido mede o \`find\` do produto inteiro: a chamada a \`indexVectors\` antes de cada busca (com o marcador \`meta.catalog_version\`, catálogo sem mudança só lê duas linhas de \`meta\`), a incorporação do objetivo, a varredura de cosseno e a fusão.

## Resultados contra as metas

| Meta | Medido | Resultado |
|---|---|---|
${summaryRows.map((c) => `| ${c.name} | ${c.value} | ${c.ok ? "atingida" : "**FALHOU**"} |`).join("\n")}

### Sync

| Execução | Tempo | Chamadas HTTP | Pontos GraphQL | Modo |
|---|---|---|---|---|
| Inicial (${runs.length} execuções retomadas pelo orçamento de 300 pontos / 200 chamadas REST) | ${sec(initialMs)} s | ${initialCalls} | ${initialPoints} | ${runs[0]!.mode} |
| Sem mudanças | ${sec(unchanged.durationMs)} s | ${unchangedCalls} | ${unchanged.graphqlCost} | ${unchanged.mode} |

### Latência de \`find\` (ms)

| Modo | Consultas | p50 | p95 | p99 | máx | Com resultado |
|---|---|---|---|---|---|---|
${latencyRow("Lexical", lexical)}
${latencyRow(`Híbrido, embedder determinístico ${dim}-d`, hybrid)}
${real ? latencyRow(`Híbrido, ${DEFAULT_MODEL} (${real.dim}-d)`, real.latency) : ""}

### Vetores

| Item | Valor |
|---|---|
| Indexar ${vectorRow.n} capacidades, ${dim}-d determinístico (primeiro \`find\` híbrido) | ${sec(hashIndexMs)} s |
${real ? `| Carregar o modelo ${DEFAULT_MODEL} | ${sec(real.loadMs)} s |\n| Indexar ${capabilityCount} capacidades com ${DEFAULT_MODEL} (${real.dim}-d) | ${sec(real.indexMs)} s |` : "| Modelo real | não instalado nesta máquina; não medido (nada é baixado) |"}
| Vetores ${dim}-d como BLOB Float32 (${vectorRow.n} linhas) | ${(vectorRow.bytes / 1024 ** 2).toFixed(1)} MiB |
| \`index.db\` no fim (com ${real ? "os dois conjuntos de vetores" : "os vetores"}) | ${(indexBytes / 1024 ** 2).toFixed(1)} MiB |
| RSS do processo do bench no fim | ${heapMiB.toFixed(0)} MiB |

## Histórico: antes e depois da correção do cliente (FD-020)

| Cliente | Sync inicial (2.000 repositórios, 5.000 capacidades) | Meta SC-003 (< 10 min) |
|---|---|---|
| Antes: plugin de throttling com o grupo \`write\` espaçado em 1 s (medição de 2026-12-10, \`npm run bench -- --throttled\` na época) | 642,2 s (643 chamadas GraphQL a ~1 s) | **NÃO atingida** (32 s acima) |
| Depois: cliente do produto atual, requisições em série sem espaçamento (esta execução) | ${sec(initialMs)} s | ${initialMs < TARGETS.t1Ms ? "atingida" : "**NÃO atingida**"} |

Causa da diferença: o \`@octokit/plugin-throttling\` 11.0.5 põe toda requisição POST, inclusive consultas GraphQL somente de leitura, no grupo \`write\` com \`minTime\` de 1 s. O cliente já recusa qualquer escrita (AC-046), então GraphQL aqui é sempre consulta; o \`client.ts\` passa a usar grupos em série (um pedido por vez, como o GitHub recomenda) sem espaçamento. O tempo restante é trabalho do sync mais a serialização das requisições. Com 5.000 capacidades o híbrido fica em ${ms(hybrid.p95)} ms (hash) e ${real ? ms(real.latency.p95) + " ms (modelo real)" : "sem modelo real"} de p95, contra ${ms(lexical.p95)} ms do lexical, com o marcador de versão do catálogo (o \`find\` não relê nem calcula SHA-256 dos 5.000 textos quando nada mudou). Medidas isoladas do produto: a varredura de cosseno custa ~1 ms e o SHA-256 dos 5.000 textos ~6 ms. Hipótese, não medida por partes: o custo restante do híbrido é ler as 5.000 linhas de BLOB de \`vectors\` a cada \`find\` (a CLI abre o banco a cada chamada) e incorporar o objetivo.

## Leitura

${failed.length === 0 ? "Todas as metas foram atingidas com o cliente do produto como entregue." : `Metas não atingidas: ${failed.map((c) => c.name).join("; ")}.`}

A decisão de armazenamento está em \`docs/adr/ADR-003-storage.md\`.

`;
  if (!args["no-report"]) writeFileSync(resolve(import.meta.dirname, "..", args.report!), report);
  console.log("");
  for (const c of summaryRows) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.value}`);
  process.exitCode = failed.length === 0 ? 0 : 1;
} finally {
  globalThis.fetch = realFetch;
  rmSync(workDir, { recursive: true, force: true });
}
