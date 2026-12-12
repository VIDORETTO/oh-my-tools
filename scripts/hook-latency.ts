/**
 * S4 (reduced): latency of the real `hook.ts` process, as Claude Code starts it.
 *
 *   node scripts/hook-latency.ts [--runs 30] [--report docs/spikes/S4-hook-latency.md]
 *
 * Every run is a fresh `node hook.ts` with the hook JSON on stdin, over the fictional catalog copied into a temp data
 * dir (never the real one). The wall time includes Node start-up, the module loads and the search. Scenarios:
 *  - early exit: proactivity left at the default (`on_request`), so the hook returns before loading the core;
 *  - silent: contextual, but the prompt is a concept question (core loaded, no search);
 *  - cooldown: contextual, a matching prompt already suggested (search runs, nothing is printed);
 *  - suggests: contextual, a matching prompt (search, injection, `suggested` event written).
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, platform, release, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { createPreferenceStore } from "../packages/core/src/index.ts";
import { loadFictionalCatalog } from "../packages/core/test/fixtures/catalog-fictional/load.ts";

const { values } = parseArgs({ options: { runs: { type: "string", default: "30" }, report: { type: "string" } } });
const RUNS = Number(values.runs);
const HOOK = join(import.meta.dirname, "..", "packages", "cli", "src", "hook.ts");
const work = mkdtempSync(join(tmpdir(), "omt-s4-"));
const template = join(work, "template");
loadFictionalCatalog(join(template, "index.db"));

function freshDataDir(level: "contextual" | null): string {
  const dir = mkdtempSync(join(work, "run-"));
  copyFileSync(join(template, "index.db"), join(dir, "index.db"));
  if (level !== null) createPreferenceStore({ dataDir: dir, project: null }).add({ kind: "proactivity", level, scope: "global" });
  return dir;
}

const input = (prompt: string) => JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s", cwd: work, prompt });
const MATCH = "I need to merge some pdf files";

function once(dataDir: string, stdin: string): { ms: number; out: string; status: number | null } {
  const t = performance.now();
  const r = spawnSync(process.execPath, ["--no-warnings", HOOK], { input: stdin, encoding: "utf8", env: { ...process.env, OMT_DATA_DIR: dataDir }, timeout: 15_000 });
  return { ms: performance.now() - t, out: r.stdout, status: r.status };
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;

interface Row {
  name: string;
  p50: number;
  p95: number;
  max: number;
  printed: number;
}

function scenario(name: string, prepare: () => { dir: string; stdin: string }, warmup: () => void = () => {}): Row {
  once(freshDataDir(null), input("warm up")); // disk cache, not counted
  const times: number[] = [];
  let printed = 0;
  for (let i = 0; i < RUNS; i++) {
    const { dir, stdin } = prepare();
    warmup();
    const r = once(dir, stdin);
    if (r.status !== 0) throw new Error(`${name}: hook exited with ${r.status}`);
    if (r.out !== "") printed++;
    times.push(r.ms);
  }
  const sorted = [...times].sort((a, b) => a - b);
  return { name, p50: percentile(sorted, 50), p95: percentile(sorted, 95), max: sorted.at(-1)!, printed };
}

const baseline = (() => {
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const t = performance.now();
    spawnSync(process.execPath, ["--no-warnings", "-e", "0"]);
    times.push(performance.now() - t);
  }
  const sorted = times.sort((a, b) => a - b);
  return { name: "bare `node -e 0` (floor)", p50: percentile(sorted, 50), p95: percentile(sorted, 95), max: sorted.at(-1)!, printed: 0 };
})();

const rows: Row[] = [
  baseline,
  scenario("early exit (on_request, default)", () => ({ dir: freshDataDir(null), stdin: input(MATCH) })),
  scenario("silent (contextual, concept question)", () => ({ dir: freshDataDir("contextual"), stdin: input("what is a pdf file") })),
  scenario("cooldown (search runs, nothing printed)", () => {
    const dir = freshDataDir("contextual");
    once(dir, input(MATCH)); // first run suggests and records
    return { dir, stdin: input(MATCH) };
  }),
  scenario("suggests (search, injection, event written)", () => ({ dir: freshDataDir("contextual"), stdin: input(MATCH) })),
];

const fmt = (ms: number) => `${ms.toFixed(0)} ms`;
const table = [
  "| Scenario | p50 | p95 | max | printed |",
  "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${fmt(r.p50)} | ${fmt(r.p95)} | ${fmt(r.max)} | ${r.printed}/${RUNS} |`),
].join("\n");

const env = `${platform()} ${release()}, ${cpus()[0]?.model.trim()} x${cpus().length}, ${(totalmem() / 2 ** 30).toFixed(0)} GiB, Node ${process.version}`;
console.log(`${env}\n\n${table}`);
if (values.report !== undefined) writeFileSync(values.report, `${env}\n\n${table}\n`);
rmSync(work, { recursive: true, force: true });
