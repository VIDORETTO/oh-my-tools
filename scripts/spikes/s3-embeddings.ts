/**
 * Spike S3 (TK-016, ADR-015): lexical only × Model2Vec static (pure JS) × multilingual-e5-small
 * (transformers.js), each alone and fused with the lexical index by RRF, on the author's golden set.
 *
 *   npx tsx scripts/spikes/s3-embeddings.ts --data <copy of the data dir> [--golden eval/local/golden.toml] \
 *     [--m2v <Model2Vec folder>]... [--e5 <folder with node_modules/@huggingface/transformers@4.3.2>] \
 *     [--passage short|medium|full] [--grid] [--json out.json]
 *
 * Each option is calibrated on the golden set (floors picked by Recall@5 + 0.5 x silence + 0.25 x MRR) and
 * checked by 2-fold cross-validation (calibrate on half the queries, measure on the other half).
 * Hybrid rows: "RRF" cuts the lexical list by a bm25 floor; "RRF, coverage" by the share of the goal's
 * words matched, as the product does (`HYBRID_COVERAGE` in packages/core/src/index/search.ts).
 *
 * Never point --data at the real data dir: the script opens `index.db` (migrations run) but writes no vectors.
 * Prints only aggregate numbers, never the golden queries (the author's data stays private).
 */
import { performance } from "node:perf_hooks";
import { statSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { computeMetrics, loadGolden, Store, type EvalCase, type GoldenQuery } from "../../packages/core/src/index.ts";
import { lexicalSearch, queryTerms } from "../../packages/core/src/index/lexical.ts";
import { capabilityText, cosine } from "../../packages/core/src/index/vector.ts";
import { rrf, RRF_K } from "../../packages/core/src/index/fusion.ts";
import { coverage, FLAG_PENALTIES, ORIGIN_WEIGHTS } from "../../packages/core/src/index/search.ts";
import { loadStaticModel } from "../../packages/embeddings/src/model2vec.ts";

const { values: args } = parseArgs({
  options: {
    data: { type: "string" },
    golden: { type: "string", default: "eval/local/golden.toml" },
    m2v: { type: "string", multiple: true },
    e5: { type: "string" },
    json: { type: "string" },
    /** Passage text: `short` (name, summary, topics: what the product embeds), `medium` (+ 300 README chars) or `full` (+ README). */
    passage: { type: "string", default: "short" },
    /** Prints Recall@5 / MRR / silence around the chosen floors for the last embedder. */
    grid: { type: "boolean", default: false },
  },
});
if (!args.data) throw new Error("--data <dir> is required (a copy of the data dir)");

/** The product embeds `capabilityText` (short); `medium` and `full` add the README start, as tried in S3. */
function passageText(r: Record<string, string>): string {
  const short = capabilityText({ name: r["name"]!, summary: r["summary"]!, topics: r["topics"]! });
  const readme = r["readme"]!.replace(/\s+/g, " ").trim();
  if (args.passage === "medium") return `${short}. ${readme.slice(0, 300)}`;
  if (args.passage === "full") return `${short}. ${readme}`.slice(0, 2000);
  return short;
}

interface Row {
  id: string;
  origin: keyof typeof ORIGIN_WEIGHTS;
  flags: string[];
  text: string;
}

const store = Store.open(join(args.data, "index.db"));
const rows = store.db
  .prepare(
    `SELECT c.id, c.origin, c.flags, s.name, s.summary, s.topics, s.readme
       FROM capabilities AS c
       JOIN repositories AS r ON r.node_id = c.repo_node_id
       JOIN capability_search AS s ON s.rid = c.rowid
      WHERE r.status = 'active'`,
  )
  .all()
  .map((row) => {
    const r = row as Record<string, string>;
    return {
      id: r["id"]!,
      origin: r["origin"] as Row["origin"],
      flags: JSON.parse(r["flags"]!) as string[],
      text: passageText(r),
    } satisfies Row;
  });
const golden = loadGolden(args.golden);
const queries = golden.queries;

/** Lexical hits per query: id → bm25 relevance, best first. */
const lexical = queries.map((query) => {
  const terms = queryTerms(query.text);
  return lexicalSearch(store.db, terms, 200).map((hit) => ({ id: hit.id, relevance: hit.relevance, coverage: coverage(hit.fields, terms) }));
});
const rowById = new Map(rows.map((row) => [row.id, row]));

interface Embedded {
  name: string;
  indexMs: number;
  queryMs: number[];
  /** Per query: similarity per capability, aligned with `rows`. */
  sims: Float32Array[];
  installBytes: number;
  modelBytes: number;
}

function dirBytes(path: string): number {
  let total = 0;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    total += entry.isDirectory() ? dirBytes(full) : entry.isSymbolicLink() ? 0 : statSync(full).size;
  }
  return total;
}

async function measure(name: string, embed: (texts: string[], role: "query" | "passage") => Promise<Float32Array[]>, sizes: { install: number; model: number }): Promise<Embedded> {
  const start = performance.now();
  const passages: Float32Array[] = [];
  for (let i = 0; i < rows.length; i += 16) passages.push(...(await embed(rows.slice(i, i + 16).map((row) => row.text), "passage")));
  const indexMs = performance.now() - start;
  const queryMs: number[] = [];
  const sims: Float32Array[] = [];
  for (const query of queries) {
    const t = performance.now();
    const [vector] = await embed([query.text], "query");
    const out = new Float32Array(rows.length);
    for (let i = 0; i < rows.length; i++) out[i] = cosine(vector!, passages[i]!);
    queryMs.push(performance.now() - t);
    sims.push(out);
  }
  return { name, indexMs, queryMs, sims, installBytes: sizes.install, modelBytes: sizes.model };
}

const weight = (row: Row) => ORIGIN_WEIGHTS[row.origin] * row.flags.reduce((f, flag) => f * (FLAG_PENALTIES[flag] ?? 1), 1);

/** One configuration → ids returned per query (top 10), as `find` would. */
function rank(q: number, config: { lexFloor: number | null; vec: Embedded | null; vecFloor: number; vecTop: number; k: number; cover?: number }): string[] {
  if (!config.vec) {
    // Lexical only: bm25 relevance x weights, as `rankCandidates` ranks it.
    return lexical[q]!
      .filter((hit) => hit.relevance >= config.lexFloor! && hit.coverage >= (config.cover ?? 0))
      .map((hit) => ({ id: hit.id, score: hit.relevance * weight(rowById.get(hit.id)!) }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, 10)
      .map((hit) => hit.id);
  }
  if (!config.vec) {
    // Lexical only: bm25 relevance x weights, as `rankCandidates` ranks it.
    return lexical[q]!
      .filter((hit) => hit.relevance >= config.lexFloor! && hit.coverage >= (config.cover ?? 0))
      .map((hit) => ({ id: hit.id, score: hit.relevance * weight(rowById.get(hit.id)!) }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, 10)
      .map((hit) => hit.id);
  }
  const lists: string[][] = [];
  if (config.lexFloor !== null) lists.push(lexical[q]!.filter((hit) => hit.relevance >= config.lexFloor! && hit.coverage >= (config.cover ?? 0)).map((hit) => hit.id));
  if (config.vec) {
    const sims = config.vec.sims[q]!;
    const order = rows.map((row, i) => ({ id: row.id, sim: sims[i]! })).filter((hit) => hit.sim >= config.vecFloor);
    order.sort((a, b) => b.sim - a.sim);
    lists.push(order.slice(0, config.vecTop).map((hit) => hit.id));
  }
  const fused = rrf(lists, config.k);
  return [...fused.entries()]
    .map(([id, score]) => ({ id, score: score * weight(rowById.get(id)!) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, 10)
    .map((hit) => hit.id);
}

function evaluate(subset: readonly number[], config: Parameters<typeof rank>[1]) {
  const cases: EvalCase[] = subset.map((q) => {
    const query = queries[q] as GoldenQuery;
    return { text: query.text, lang: query.lang, expect: query.expect, got: rank(q, config) };
  });
  const m = computeMetrics(cases);
  const byLang = (lang: "pt" | "en") => {
    const c = computeMetrics(cases.filter((x) => x.lang === lang));
    return c.recall5;
  };
  return { recall5: m.recall5 ?? 0, mrr: m.mrr ?? 0, silence: m.silence ?? 0, recallPt: byLang("pt"), recallEn: byLang("en") };
}

/** Objective for calibrating floors: Recall@5 first, silence as tie-breaker (FR-019: relevance before silence). */
const objective = (m: ReturnType<typeof evaluate>) => m.recall5 + 0.5 * m.silence + 0.25 * m.mrr;

const all = queries.map((_, i) => i);
const LEX_FLOORS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 25];
const VEC_FLOORS = [0, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.82, 0.84, 0.86, 0.88, 0.9, 0.92];

type Config = Parameters<typeof rank>[1];
function grid(vec: Embedded | null, mode: "lexical" | "vector" | "hybrid" | "hybrid-cover"): Config[] {
  const out: Config[] = [];
  if (mode === "hybrid-cover") {
    for (const cover of [0.3, 0.4, 0.5, 0.6, 0.67, 0.75]) for (const vecFloor of VEC_FLOORS) for (const vecTop of [5, 10, 20]) out.push({ lexFloor: 1, cover, vec, vecFloor, vecTop, k: RRF_K });
    return out;
  }
  const lexFloors = mode === "vector" ? [null] : LEX_FLOORS;
  const vecFloors = mode === "lexical" ? [0] : VEC_FLOORS;
  for (const lexFloor of lexFloors) for (const vecFloor of vecFloors) for (const vecTop of mode === "lexical" ? [200] : [5, 10, 20, 200]) out.push({ lexFloor, vec: mode === "lexical" ? null : vec, vecFloor, vecTop, k: RRF_K });
  return out;
}

function best(configs: Config[], subset: readonly number[]): Config {
  return configs.reduce((a, b) => (objective(evaluate(subset, b)) > objective(evaluate(subset, a)) ? b : a));
}

/** 2-fold check: calibrate on even queries, measure on odd, and the reverse; mean of the two. */
function crossValidated(configs: Config[]) {
  const even = all.filter((i) => i % 2 === 0);
  const odd = all.filter((i) => i % 2 === 1);
  const a = evaluate(odd, best(configs, even));
  const b = evaluate(even, best(configs, odd));
  return { recall5: (a.recall5 + b.recall5) / 2, mrr: (a.mrr + b.mrr) / 2, silence: (a.silence + b.silence) / 2 };
}

const embedded: Embedded[] = [];

for (const dir of args.m2v ?? []) {
  const name = basename(dir);
  const t = performance.now();
  const model = loadStaticModel(dir);
  const loadMs = performance.now() - t;
  const result = await measure(name, async (texts) => texts.map((text) => model.encode(text)), {
    install: dirBytes(join("node_modules", "@huggingface", "tokenizers")),
    model: dirBytes(dir),
  });
  console.error(`${name}: load ${loadMs.toFixed(0)} ms`);
  embedded.push(result);
}

if (args.e5) {
  const url = pathToFileURL(join(args.e5, "node_modules", "@huggingface", "transformers", "dist", "transformers.node.mjs")).href;
  const transformers = (await import(url)) as {
    env: { cacheDir: string; allowRemoteModels: boolean };
    pipeline: (task: string, model: string, options: object) => Promise<(texts: string[], options: object) => Promise<{ data: Float32Array; dims: number[] }>>;
  };
  const cacheDir = join(args.e5, "models");
  transformers.env.cacheDir = cacheDir;
  const t = performance.now();
  const extractor = await transformers.pipeline("feature-extraction", "Xenova/multilingual-e5-small", { dtype: "q8" });
  console.error(`e5-small q8: load ${(performance.now() - t).toFixed(0)} ms`);
  const result = await measure(
    "e5-small-q8",
    async (texts, role) => {
      const output = await extractor(
        texts.map((text) => `${role}: ${text}`),
        { pooling: "mean", normalize: true },
      );
      const dim = output.dims.at(-1)!;
      return texts.map((_, i) => output.data.slice(i * dim, (i + 1) * dim));
    },
    { install: dirBytes(join(args.e5, "node_modules")), model: dirBytes(cacheDir) },
  );
  embedded.push(result);
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const fmt = (x: number | null) => (x === null ? "n/a" : x.toFixed(3));
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]!;

const report: Record<string, unknown>[] = [];
function line(name: string, configs: Config[], vec: Embedded | null) {
  const chosen = best(configs, all);
  const m = evaluate(all, chosen);
  const cv = crossValidated(configs);
  const row = {
    option: name,
    lexFloor: chosen.lexFloor,
    cover: chosen.cover ?? null,
    vecFloor: chosen.vec ? chosen.vecFloor : null,
    vecTop: chosen.vec ? chosen.vecTop : null,
    recall5: m.recall5,
    mrr: m.mrr,
    silence: m.silence,
    recallPt: m.recallPt,
    recallEn: m.recallEn,
    cvRecall5: cv.recall5,
    cvMrr: cv.mrr,
    cvSilence: cv.silence,
    indexMs: vec?.indexMs ?? null,
    queryMsP50: vec ? pct(vec.queryMs, 50) : null,
    queryMsP95: vec ? pct(vec.queryMs, 95) : null,
    install: vec ? mb(vec.installBytes) : "0",
    model: vec ? mb(vec.modelBytes) : "0",
  };
  report.push(row);
  console.log(
    [
      name.padEnd(28),
      `floors lex=${String(row.lexFloor).padEnd(4)} cover=${String(row.cover).padEnd(4)} vec=${String(row.vecFloor).padEnd(5)} top=${String(row.vecTop).padEnd(4)}`,
      `R@5 ${fmt(row.recall5)} (pt ${fmt(row.recallPt)} en ${fmt(row.recallEn)})`,
      `MRR ${fmt(row.mrr)}`,
      `silence ${fmt(row.silence)}`,
      `| 2-fold R@5 ${fmt(row.cvRecall5)} MRR ${fmt(row.cvMrr)} sil ${fmt(row.cvSilence)}`,
      vec ? `| index ${(vec.indexMs / 1000).toFixed(1)} s, query p50 ${row.queryMsP50!.toFixed(1)} ms p95 ${row.queryMsP95!.toFixed(1)} ms, install ${row.install}, model ${row.model}` : "",
    ].join("  "),
  );
}

console.log(`catalog: ${rows.length} capabilities; golden: ${queries.length} queries (${queries.filter((q) => q.expect.length === 0).length} none)`);
const asIs = evaluate(all, { lexFloor: 1, vec: null, vecFloor: 0, vecTop: 200, k: RRF_K });
console.log(`lexical as shipped (floor 1): R@5 ${fmt(asIs.recall5)} MRR ${fmt(asIs.mrr)} silence ${fmt(asIs.silence)}`);
line("(c) lexical only", grid(null, "lexical"), null);
for (const lexFloor of [8, 10, 12, 14]) {
  const m = evaluate(all, { lexFloor, vec: null, vecFloor: 0, vecTop: 200, k: RRF_K });
  console.log(`  lexical floor ${lexFloor}: R@5 ${fmt(m.recall5)} MRR ${fmt(m.mrr)} silence ${fmt(m.silence)}`);
}
for (const vec of embedded) {
  line(`${vec.name} alone`, grid(vec, "vector"), vec);
  line(`${vec.name} + lexical (RRF)`, grid(vec, "hybrid"), vec);
  line(`${vec.name} + lexical (RRF, coverage)`, grid(vec, "hybrid-cover"), vec);
}
if (args.grid && embedded.length > 0) {
  // Sensitivity of the last embedder + lexical: coverage floor (lexical) x cosine floor and cut (vector).
  const vec = embedded.at(-1)!;
  console.log(`grid for ${vec.name} + lexical (R@5 / MRR / silence):`);
  for (const cover of [0.3, 0.4, 0.5, 0.6, 0.67, 0.75, 1]) {
    const cells = ([[0.3, 5], [0.35, 5], [0.4, 5], [0.3, 10], [0.35, 10], [0.4, 10]] as const).map(([vecFloor, vecTop]) => {
      const m = evaluate(all, { lexFloor: 1, cover, vec, vecFloor, vecTop, k: RRF_K });
      return `cos ${vecFloor} top ${vecTop}: ${fmt(m.recall5)}/${fmt(m.mrr)}/${fmt(m.silence)}`;
    });
    console.log(`  coverage ${cover}  ${cells.join("  ")}`);
  }
}
if (args.json) writeFileSync(args.json, `${JSON.stringify(report, null, 2)}\n`);
store.close();
