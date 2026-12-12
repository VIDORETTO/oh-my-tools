/**
 * Synthetic GitHub account for the scale bench (TK-017, SC-002 to SC-004): deterministic, fictional,
 * READMEs in Portuguese and English built from a vocabulary of tasks and objects.
 */
import { FakeGitHub } from "../../packages/source-github/test/fake-github.ts";

/** Small deterministic PRNG (mulberry32), so every run builds the same account. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Concept {
  en: [verb: string, object: string];
  pt: [verb: string, object: string];
}

const CONCEPTS: Concept[] = [
  { en: ["extract", "tables from PDF invoices"], pt: ["extrair", "tabelas de notas fiscais em PDF"] },
  { en: ["merge", "pdf files"], pt: ["juntar", "arquivos pdf"] },
  { en: ["convert", "spreadsheets to CSV"], pt: ["converter", "planilhas para CSV"] },
  { en: ["format", "json documents"], pt: ["formatar", "documentos json"] },
  { en: ["resize", "images in batch"], pt: ["redimensionar", "imagens em lote"] },
  { en: ["record", "the terminal as a gif"], pt: ["gravar", "o terminal como gif"] },
  { en: ["transcribe", "audio meetings"], pt: ["transcrever", "reunioes em audio"] },
  { en: ["summarize", "long articles"], pt: ["resumir", "artigos longos"] },
  { en: ["lint", "markdown files"], pt: ["verificar", "arquivos markdown"] },
  { en: ["backup", "postgres databases"], pt: ["fazer backup", "de bancos postgres"] },
  { en: ["schedule", "cron jobs"], pt: ["agendar", "tarefas cron"] },
  { en: ["scrape", "product prices"], pt: ["coletar", "precos de produtos"] },
  { en: ["translate", "subtitles"], pt: ["traduzir", "legendas"] },
  { en: ["compress", "video files"], pt: ["comprimir", "arquivos de video"] },
  { en: ["generate", "release notes"], pt: ["gerar", "notas de versao"] },
  { en: ["validate", "openapi schemas"], pt: ["validar", "esquemas openapi"] },
  { en: ["monitor", "server uptime"], pt: ["monitorar", "disponibilidade de servidores"] },
  { en: ["rename", "files by date"], pt: ["renomear", "arquivos por data"] },
  { en: ["parse", "log files"], pt: ["analisar", "arquivos de log"] },
  { en: ["encrypt", "secrets in env files"], pt: ["criptografar", "segredos em arquivos env"] },
  { en: ["deploy", "static sites"], pt: ["publicar", "sites estaticos"] },
  { en: ["diff", "database schemas"], pt: ["comparar", "esquemas de banco de dados"] },
  { en: ["search", "code across repositories"], pt: ["buscar", "codigo em varios repositorios"] },
  { en: ["render", "charts from csv"], pt: ["desenhar", "graficos a partir de csv"] },
  { en: ["clean", "duplicate contacts"], pt: ["limpar", "contatos duplicados"] },
];

const KINDS = ["cli", "library", "skill", "mcp-server", "agent-kit", "action"];
const LANGS = ["TypeScript", "Python", "Go", "Rust", "Shell"];
const TOPICS = ["cli", "automation", "pdf", "data", "devtools", "ai", "files", "media", "productivity", "text"];

export interface BenchAccountOptions {
  repositories: number;
  /** Repositories owned by the viewer; each gets `skillsPerOwned` skills (T2), the rest are starred. */
  owned: number;
  skillsPerOwned: number;
  seed?: number;
}

export interface BenchAccount {
  fake: FakeGitHub;
  owned: number;
  starred: number;
  /** Capabilities the sync should end with: one T1 per repository plus every skill. */
  expectedCapabilities: number;
}

export function readme(name: string, concept: Concept, lang: "en" | "pt", variant: number): string {
  const [verb, object] = concept[lang];
  const intro =
    lang === "en"
      ? [`${name} lets you ${verb} ${object} from the terminal.`, `A small tool to ${verb} ${object}, built for scripts and agents.`, `Fast, local-first helper that can ${verb} ${object}.`][variant % 3]
      : [`${name} permite ${verb} ${object} pelo terminal.`, `Uma ferramenta pequena para ${verb} ${object}, feita para scripts e agentes.`, `Ajudante local e rapido que sabe ${verb} ${object}.`][variant % 3];
  const body =
    lang === "en"
      ? `## Install\n\n\`\`\`sh\nnpm i -g ${name}\n\`\`\`\n\n## Usage\n\nRun \`${name} --help\`. Supports batch mode, dry runs and JSON output.\n\n## License\n\nMIT\n`
      : `## Instalacao\n\n\`\`\`sh\nnpm i -g ${name}\n\`\`\`\n\n## Uso\n\nExecute \`${name} --help\`. Aceita modo em lote, simulacao e saida em JSON.\n\n## Licenca\n\nMIT\n`;
  return `# ${name}\n\n${intro}\n\n${body}`;
}

function skillText(name: string, concept: Concept, lang: "en" | "pt"): string {
  const [verb, object] = concept[lang];
  return `---\nname: ${name}\ndescription: ${lang === "en" ? "Use to" : "Use para"} ${verb} ${object}.\n---\n\n# ${name}\n\n${verb} ${object}.\n`;
}

export function buildAccount(options: BenchAccountOptions): BenchAccount {
  const random = rng(options.seed ?? 42);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const fake = new FakeGitHub("ana");
  for (let i = 0; i < options.repositories; i++) {
    const owned = i < options.owned;
    const concept = pick(CONCEPTS);
    const lang = random() < 0.5 ? "en" : "pt";
    const name = `${pick(KINDS)}-${i.toString(36)}-${concept.en[0]}`;
    const files: Record<string, string> = {};
    if (owned) {
      for (let s = 0; s < options.skillsPerOwned; s++) {
        const skillConcept = pick(CONCEPTS);
        const skillLang = random() < 0.5 ? "en" : "pt";
        const skillName = `${skillConcept.en[0]}-${s}`;
        files[`skills/${skillName}/SKILL.md`] = skillText(skillName, skillConcept, skillLang);
      }
    }
    const init = {
      description: lang === "en" ? `${concept.en[0]} ${concept.en[1]}` : `${concept.pt[0]} ${concept.pt[1]}`,
      topics: [pick(TOPICS), pick(TOPICS)],
      languages: { [pick(LANGS)]: 1000 + Math.floor(random() * 9000) },
      stars: Math.floor(random() * 500),
      readme: readme(name, concept, lang, i),
      files,
    };
    if (owned) fake.addRepo(`ana/${name}-${i}`, init);
    else {
      const owner = `dev${Math.floor(random() * 300)}`;
      fake.star(`${owner}/${name}-${i}`, init);
    }
  }
  return { fake, owned: options.owned, starred: options.repositories - options.owned, expectedCapabilities: options.repositories + options.owned * options.skillsPerOwned };
}

/** Goals in both languages for the `find` latency run; deterministic. */
export function buildQueries(count: number, seed = 7): string[] {
  const random = rng(seed);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const concept = CONCEPTS[Math.floor(random() * CONCEPTS.length)]!;
    const lang = random() < 0.5 ? "en" : "pt";
    const [verb, object] = concept[lang];
    const shape = i % 4;
    out.push(shape === 0 ? `${verb} ${object}` : shape === 1 ? object : shape === 2 ? `${verb} ${object.split(" ")[0]}` : `how to ${verb} ${object}`.slice(0, 60));
  }
  // A few goals that match nothing.
  out.push("receita de bolo de cenoura", "quantum chromodynamics lattice");
  return out;
}
