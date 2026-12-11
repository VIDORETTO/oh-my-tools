/**
 * Drafts a golden set from the local catalog (TK-007). The draft only proposes:
 * every query is marked `# TODO: confirmar`; the executor (not the author) labels the golden set
 * (spec rev 2, FR-024), confirming each `expect` before it is saved.
 *
 *   npx tsx scripts/golden/draft.ts [--out eval/local/golden.draft.toml] [--data-dir <dir>] [--size 80]
 *
 * Reads the local catalog file only; no network. The output may name private
 * repositories, so it is written only to a git-ignored folder (eval/local/) or
 * outside the repository.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveCatalogPaths } from "../../packages/core/src/config/config.ts";
import { Store } from "../../packages/core/src/store/store.ts";

export const DEFAULT_OUT = "eval/local/golden.draft.toml";
const REPO_ROOT = resolve(import.meta.dirname, "..", "..");
const NONE_SHARE = 0.3;
const TEXT_MAX = 90;
const ORIGIN_ORDER = ["toolkit", "owned", "starred", "external"];

export interface DraftSource {
  id: string;
  name: string;
  origin: string;
  /** Best available human description: summary, description or README first paragraph. */
  text: string | null;
}

export interface DraftOptions {
  size?: number;
  /** Stamp written in the header; defaults to today. */
  generatedAt?: string;
}

/** Tasks unlikely to be covered by a developer's tool catalog: candidates for `none`. */
const NONE_CANDIDATES: readonly { text: string; lang: "pt" | "en" }[] = [
  { text: "agendar consulta no dentista", lang: "pt" },
  { text: "book a table for dinner tonight", lang: "en" },
  { text: "calcular o imposto de renda do ano", lang: "pt" },
  { text: "translate a lease agreement into German", lang: "en" },
  { text: "receita de bolo de cenoura sem glúten", lang: "pt" },
  { text: "plan a two-week trip to Japan", lang: "en" },
  { text: "escrever um poema de aniversário para minha mãe", lang: "pt" },
  { text: "compare health insurance plans", lang: "en" },
  { text: "renovar a carteira de motorista", lang: "pt" },
  { text: "choose a running shoe for flat feet", lang: "en" },
  { text: "montar um treino de musculação para iniciantes", lang: "pt" },
  { text: "write a wedding speech", lang: "en" },
  { text: "cotação do dólar hoje", lang: "pt" },
  { text: "fix a leaking kitchen faucet", lang: "en" },
  { text: "organizar uma festa infantil", lang: "pt" },
  { text: "learn to play guitar chords", lang: "en" },
  { text: "negociar o aluguel com o proprietário", lang: "pt" },
  { text: "find a pediatrician near me", lang: "en" },
  { text: "fazer a declaração do MEI", lang: "pt" },
  { text: "train a puppy to stop biting", lang: "en" },
  { text: "escolher um plano de celular pré-pago", lang: "pt" },
  { text: "repot an orchid", lang: "en" },
  { text: "calcular a rescisão do contrato de trabalho", lang: "pt" },
  { text: "write a cover letter for a teaching job", lang: "en" },
  { text: "dicas para dormir melhor", lang: "pt" },
  { text: "convert a recipe from cups to grams", lang: "en" },
  { text: "pedir segunda via da conta de luz", lang: "pt" },
  { text: "pick a color palette for a living room", lang: "en" },
  { text: "preparar uma apresentação sobre a história do Brasil", lang: "pt" },
  { text: "meditation routine for beginners", lang: "en" },
];

const PT_HINT = /[ãõçáéíóúâêô]|\b(?:de|para|em|com|uma?|que|não|arquivos?|dados|página|texto|gerar|converte|extrai|ferramenta)\b/i;

export function detectLang(text: string): "pt" | "en" {
  return PT_HINT.test(text) ? "pt" : "en";
}

/** Reads capability ids, names, origins and descriptions from a catalog file. */
export function readDraftSources(indexFile: string): DraftSource[] {
  const store = Store.open(indexFile);
  try {
    const rows = store.db
      .prepare(
        `SELECT c.id AS id, c.name AS name, c.origin AS origin,
                coalesce(json_extract(c.card, '$.summary'), json_extract(c.card, '$.description'), json_extract(c.card, '$.readme.firstParagraph')) AS text
           FROM capabilities c ORDER BY c.id`,
      )
      .all() as { id: string; name: string; origin: string; text: string | null }[];
    return rows.map((row) => ({ id: row.id, name: row.name, origin: row.origin, text: row.text }));
  } finally {
    store.close();
  }
}

function queryText(text: string): string {
  let clean = text.replace(/\s+/g, " ").trim().replace(/[.!;:]+$/, "");
  if (clean.length > TEXT_MAX) clean = clean.slice(0, TEXT_MAX).replace(/\s+\S*$/, "");
  return clean.charAt(0).toLowerCase() + clean.slice(1);
}

/** Round-robin across origins so toolkit, owned and starred all appear. */
function interleave(sources: DraftSource[]): DraftSource[] {
  const groups = new Map<string, DraftSource[]>();
  for (const source of sources) {
    const group = groups.get(source.origin) ?? [];
    group.push(source);
    groups.set(source.origin, group);
  }
  const order = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const out: DraftSource[] = [];
  for (let i = 0; out.length < sources.length; i++) {
    for (const origin of order) {
      const item = groups.get(origin)![i];
      if (item) out.push(item);
    }
  }
  return out;
}

const rank = (origin: string) => {
  const index = ORIGIN_ORDER.indexOf(origin);
  return index === -1 ? ORIGIN_ORDER.length : index;
};

export function buildDraft(sources: DraftSource[], options: DraftOptions = {}): string {
  const size = options.size ?? 80;
  const wanted = size - Math.round(size * NONE_SHARE);

  const positives: { text: string; lang: "pt" | "en"; id: string; origin: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const source of interleave(sources.filter((s) => s.text && s.text.trim() !== ""))) {
    if (positives.length >= wanted) break;
    const text = queryText(source.text!);
    if (text.length < 8 || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    positives.push({ text, lang: detectLang(text), id: source.id, origin: source.origin, name: source.name });
  }
  const noneCount = positives.length === wanted ? size - wanted : Math.round((positives.length * NONE_SHARE) / (1 - NONE_SHARE));
  const nones = NONE_CANDIDATES.filter((c) => !seen.has(c.text.toLowerCase())).slice(0, noneCount);

  const out = [
    "# Golden set DRAFT, generated from the local catalog. Not labelled yet.",
    `# Generated: ${options.generatedAt ?? new Date().toISOString().slice(0, 10)}. ${positives.length} catalog queries, ${nones.length} none candidates.`,
    "# The executor labels this set (FR-024): for each query, rewrite the text the way a user would ask,",
    "# fix `expect` (every capability that should match, or [] for none), then delete its TODO line.",
    "# Save the confirmed set as eval/local/golden.toml (git-ignored).",
    "version = 1",
    "",
  ];
  const entry = (text: string, lang: string, expect: string[], notes: string) =>
    out.push("# TODO: confirmar", "[[query]]", `text = ${JSON.stringify(text)}`, `lang = "${lang}"`, `expect = [${expect.map((id) => JSON.stringify(id)).join(", ")}]`, `notes = ${JSON.stringify(notes)}`, "");
  for (const p of positives) entry(p.text, p.lang, [p.id], `draft: ${p.origin} ${p.name}, from its description`);
  for (const n of nones) entry(n.text, n.lang, [], "draft: none candidate");
  return `${out.join("\n").trimEnd()}\n`;
}

/** The draft may name private repositories: only git-ignored eval/local/ or outside the repository. */
export function assertSafeOut(out: string): string {
  const absolute = resolve(out);
  const inRepo = relative(REPO_ROOT, absolute);
  const outside = inRepo.startsWith("..") || resolve(inRepo) === inRepo;
  const local = resolve(REPO_ROOT, "eval", "local") + sep;
  if (!outside && !absolute.startsWith(local)) {
    throw new Error(`Refusing to write the draft to ${out}: inside the repository it may only go under eval/local/ (git-ignored).`);
  }
  return absolute;
}

function arg(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

function main(argv: string[]): void {
  const out = assertSafeOut(arg(argv, "--out") ?? resolve(REPO_ROOT, DEFAULT_OUT));
  const dataDir = arg(argv, "--data-dir");
  const sizeArg = arg(argv, "--size");
  const size = sizeArg === undefined ? 80 : Number(sizeArg);
  if (!Number.isInteger(size) || size < 1) throw new Error(`--size must be a positive integer, got ${sizeArg}`);
  const { indexFile } = resolveCatalogPaths(dataDir === undefined ? {} : { dataDir });
  const draft = buildDraft(readDraftSources(indexFile), { size });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, draft);
  const queries = draft.split("\n").filter((line) => line === "[[query]]").length;
  process.stdout.write(`Wrote ${queries} draft queries to ${out}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
