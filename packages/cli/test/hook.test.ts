import { describe, expect, it } from "vitest";
import {
  estimateTokens,
  formatHookContext,
  selectSuggestions,
  wantsSuggestion,
  HOOK_MAX_ITEMS,
  HOOK_MAX_TOKENS,
  type FeedbackEvent,
  type FindItem,
} from "@oh-my-tools/core";

const NOW = new Date("2026-12-12T12:00:00.000Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

function item(name: string, score: number, extra: Partial<FindItem> = {}): FindItem {
  return { id: `gh:o/${name}#x`, name, kind: "cli", origin: "starred", summary: `${name} does a thing.`, score, why: ["w"], flags: [], ...extra };
}
function event(type: FeedbackEvent["type"], capabilityId: string, createdAt: string, project: string | null = "github.com/o/app"): FeedbackEvent {
  return { id: 1, type, capabilityId, project, harness: "claude-code", reason: null, flags: [], createdAt };
}

describe("wantsSuggestion: the intent gate (MASTER 13.3)", () => {
  it.each(["off", "on_request"] as const)("never at level %s, whatever the prompt says", (level) => {
    expect(wantsSuggestion(level, "preciso juntar uns PDFs")).toBe(false);
    expect(wantsSuggestion(level, "create a script to merge pdf files")).toBe(false);
  });

  it.each(["preciso juntar uns PDFs", "create a script to convert markdown", "quero automatizar o backup", "I need to extract tables from invoices"])(
    "contextual: a build signal passes (%s)",
    (prompt) => expect(wantsSuggestion("contextual", prompt)).toBe(true),
  );

  it.each(["o que é um monorepo?", "what is a monorepo", "explain how promises work", "fix typo in readme", "corrigir esse bug no login", "ok", "/clear", "   "])(
    "contextual: concept questions, small fixes and noise stay silent (%s)",
    (prompt) => expect(wantsSuggestion("contextual", prompt)).toBe(false),
  );

  it("proactive also reacts to a plain task, but still not to questions, slash commands or one-word prompts", () => {
    expect(wantsSuggestion("proactive", "list the files under src that import axios")).toBe(true);
    expect(wantsSuggestion("proactive", "what is a monorepo")).toBe(false);
    expect(wantsSuggestion("proactive", "/help me")).toBe(false);
    expect(wantsSuggestion("proactive", "thanks")).toBe(false);
  });
});

describe("selectSuggestions: threshold, cooldown, budget", () => {
  const base = { level: "contextual" as const, mode: "lexical" as const, now: NOW, events: [] as FeedbackEvent[] };

  it("keeps only items above the level's threshold, which is higher for contextual than for proactive", () => {
    const items = [item("strong", 12), item("middle", 5), item("weak", 2)];
    expect(selectSuggestions({ ...base, items }).map((i) => i.name)).toEqual(["strong"]);
    expect(selectSuggestions({ ...base, level: "proactive", items }).map((i) => i.name)).toEqual(["strong", "middle"]);
  });

  it("drops items far weaker than the best one, and suspicious ones", () => {
    const items = [item("best", 20), item("far-behind", 7), item("sus", 19, { flags: ["suspicious"] })];
    expect(selectSuggestions({ ...base, items }).map((i) => i.name)).toEqual(["best"]);
  });

  it("offers at most three", () => {
    const items = ["a", "b", "c", "d", "e"].map((n, i) => item(n, 20 - i));
    expect(selectSuggestions({ ...base, items })).toHaveLength(HOOK_MAX_ITEMS);
  });

  it("does not repeat a capability suggested in the last 24 hours, but does after that", () => {
    const items = [item("pdf-merge", 12), item("other", 11)];
    const recent = [event("suggested", "gh:o/pdf-merge#x", hoursAgo(23))];
    expect(selectSuggestions({ ...base, items, events: recent }).map((i) => i.name)).toEqual(["other"]);
    const old = [event("suggested", "gh:o/pdf-merge#x", hoursAgo(25))];
    expect(selectSuggestions({ ...base, items, events: old }).map((i) => i.name)).toEqual(["pdf-merge", "other"]);
  });

  it("does not offer again, for a week, what the user rejected", () => {
    const items = [item("pdf-merge", 12)];
    expect(selectSuggestions({ ...base, items, events: [event("rejected", "gh:o/pdf-merge#x", hoursAgo(24 * 6))] })).toEqual([]);
    expect(selectSuggestions({ ...base, items, events: [event("rejected", "gh:o/pdf-merge#x", hoursAgo(24 * 8))] })).toHaveLength(1);
  });

  it("hybrid scores have another scale, so only the relative cut applies", () => {
    const items = [item("a", 0.03), item("b", 0.025), item("c", 0.005)];
    expect(selectSuggestions({ ...base, mode: "hybrid", items }).map((i) => i.name)).toEqual(["a", "b"]);
  });
});

describe("formatHookContext: facts, short (R1: no imperative framing)", () => {
  it("is empty without items", () => {
    expect(formatHookContext([])).toBe("");
  });

  it("states what the local catalog matched, with origin and id, and fits 150 tokens even with long summaries", () => {
    const long = "x".repeat(900);
    const text = formatHookContext([item("pdf-merge", 12, { summary: long }), item("b", 11, { summary: long }), item("c", 10, { summary: long })]);
    expect(text).toMatch(/^omt catalog matches for this prompt/);
    expect(text).toContain("pdf-merge [starred] gh:o/pdf-merge#x");
    expect(estimateTokens(text)).toBeLessThanOrEqual(HOOK_MAX_TOKENS);
  });

  it("has no imperative or instruction-like wording", () => {
    const text = formatHookContext([item("pdf-merge", 12)]);
    expect(text).not.toMatch(/\b(you must|you should|please|ignore|do not|don't|always|never|mention|ask the user|call )/i);
    expect(text).toMatch(/unverified/);
  });
});

// ---------------------------------------------------------------------------------------------
// decide / main over a fictional catalog in a temp data dir (never the real one)
// ---------------------------------------------------------------------------------------------
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import { createFeedback, createPreferenceStore, type Embedder } from "@oh-my-tools/core";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";
import { decide, main } from "../src/hook.ts";

let dataDir: string;
let work: string;
beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-hook-data-"));
  work = mkdtempSync(join(tmpdir(), "omt-hook-work-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});
afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true });
});

const env = () => ({ OMT_DATA_DIR: dataDir });
const setLevel = (level: "off" | "on_request" | "contextual" | "proactive", project: null = null) =>
  createPreferenceStore({ dataDir, project }).add({ kind: "proactivity", level, scope: "global" });
const prompt = (text: string, cwd = work) => ({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd, prompt: text });
const context = (out: Awaited<ReturnType<typeof decide>>) => out?.hookSpecificOutput.additionalContext ?? "";

/** Maps a few Portuguese and English words onto the same concepts; stands in for the embedding model (which the hook does not load). */
class ConceptEmbedder implements Embedder {
  readonly model = "concept-test";
  private static readonly CONCEPTS = [["juntar", "unir", "merge", "combine", "junte"], ["pdf", "pdfs"], ["extract", "extrair", "extrai", "tabelas", "tables"]];
  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    return texts.map((text) => {
      const v = new Float32Array(ConceptEmbedder.CONCEPTS.length + 1);
      const words = text.toLowerCase().split(/[^a-zà-ú0-9]+/);
      for (const w of words) {
        const at = ConceptEmbedder.CONCEPTS.findIndex((group) => group.includes(w));
        v[at === -1 ? ConceptEmbedder.CONCEPTS.length : at]! += 1;
      }
      v[ConceptEmbedder.CONCEPTS.length] = 0;
      return v;
    });
  }
}

describe("decide: what the hook says (AC-026)", () => {
  it("on_request, the default, is silent and records nothing", async () => {
    expect(await decide(prompt("I need to merge some pdf files"), { env: env() })).toBeNull();
    expect(createFeedback({ dataDir }).listEvents()).toEqual([]);
  });

  it("contextual: a build prompt that matches the catalog gets one block of facts, as the UserPromptSubmit JSON", async () => {
    setLevel("contextual");
    const out = await decide(prompt("I need to merge some pdf files"), { env: env() });
    expect(out).not.toBeNull();
    expect(out!.hookSpecificOutput.hookEventName).toBe("UserPromptSubmit");
    const text = context(out);
    expect(text).toMatch(/^omt catalog matches for this prompt/);
    expect(text).toContain("pdf-merge");
    expect(estimateTokens(text)).toBeLessThanOrEqual(HOOK_MAX_TOKENS);
    expect(text).not.toMatch(/\b(you must|you should|please|ignore|do not|always|never)\b/i);
  });

  it("the Portuguese prompt of AC-026 works once the search can match by meaning (injected embedder)", async () => {
    setLevel("contextual");
    expect(await decide(prompt("preciso juntar uns PDFs"), { env: env() })).toBeNull(); // lexical only: no shared words
    const out = await decide(prompt("preciso juntar uns PDFs"), { env: env(), embedder: new ConceptEmbedder() });
    expect(context(out)).toContain("pdf-merge");
  });

  it("an unrelated build prompt, a concept question, a slash command and a small fix stay silent", async () => {
    setLevel("contextual");
    for (const text of ["preciso de uma receita de bolo de cenoura", "o que é um PDF?", "/compact", "fix typo in the pdf readme"]) {
      expect(await decide(prompt(text), { env: env() })).toBeNull();
    }
  });

  it("proactive reacts to a plain task that contextual would skip", async () => {
    setLevel("proactive");
    expect(context(await decide(prompt("show me how the merge of pdf files is done here"), { env: env() }))).toContain("pdf-merge");
  });

  it("a blocked capability is never injected", async () => {
    setLevel("contextual");
    createPreferenceStore({ dataDir, project: null }).add({ kind: "block", target: { capability: "gh:paper/pdf-merge#" }, scope: "global" });
    const text = context(await decide(prompt("I need to merge some pdf files"), { env: env() }));
    expect(text).not.toContain("pdf-merge");
  });
});

describe("decide: precision over recall (FD-001)", () => {
  const names = (out: Awaited<ReturnType<typeof decide>>) => [...context(out).matchAll(/(\S+) \[(?:toolkit|owned|starred|external)\]/g)].map((m) => m[1]!);
  const ask = async (text: string) => names(await decide(prompt(text), { env: env() }));

  // Positives: every meaningful word of the prompt is in the name, summary, topics or notes of the item the user would want.
  it.each([
    ["I need to create a GIF from a screen recording of my app", "screen-gif"],
    ["create a gif of my screen", "screen-gif"],
    ["create a script to merge pdf files", "pdf-merge"],
    ["I need to extract tables from a PDF", "pdf-extract"],
    ["create a script to merge notes by tag", "notes-hub"],
  ])("suggests for %s", async (text, expected) => {
    setLevel("contextual");
    expect(await ask(text)).toContain(expected);
  });

  // Negatives: generic overlaps (one word in a topic, or only in a README) must stay silent.
  it.each([
    "implement a kanban timer", // kanban-cli and pomodoro each cover one word
    "create a dashboard to show the screen time of my app", // color-pick covers "screen" only
    "I need to build a feature to merge notes into one report", // notes-hub mentions merge in its README only
    "create a script to print my app logs to PDF", // pdf-gone covers "pdf" only
  ])("stays silent for %s", async (text) => {
    setLevel("contextual");
    expect(await ask(text)).toEqual([]);
  });

  it("the GIF prompt suggests only what covers it, not items that share one generic word", async () => {
    setLevel("contextual");
    expect(await ask("I need to create a GIF from a screen recording of my app")).toEqual(["screen-gif"]);
  });
});

describe("decide: cooldown through `suggested` events (AC-027)", () => {
  it("records what it suggested, and does not repeat it for 24 hours in the same project, but does after", async () => {
    setLevel("contextual");
    let now = new Date("2026-12-12T10:00:00.000Z");
    const deps = { env: env(), now: () => now };
    const first = await decide(prompt("I need to merge some pdf files"), deps);
    expect(context(first)).toContain("pdf-merge");
    const events = createFeedback({ dataDir }).listEvents({ type: "suggested" });
    expect(events.map((e) => e.capabilityId)).toContain("gh:paper/pdf-merge#");
    expect(events[0]).toMatchObject({ harness: "claude-code", project: null });

    now = new Date("2026-12-12T20:00:00.000Z");
    expect(await decide(prompt("I need to merge some pdf files"), deps)).toBeNull();
    now = new Date("2026-12-13T10:30:00.000Z");
    expect(context(await decide(prompt("I need to merge some pdf files"), deps))).toContain("pdf-merge");
  });

  it("is per project: another repository still gets the suggestion", async () => {
    setLevel("contextual");
    const repo = (name: string) => {
      const dir = join(work, name);
      mkdirSync(dir, { recursive: true });
      execFileSync("git", ["init", "-q"], { cwd: dir });
      execFileSync("git", ["remote", "add", "origin", `https://example.invalid/me/${name}.git`], { cwd: dir });
      return dir;
    };
    const a = repo("app-a");
    const b = repo("app-b");
    const ask = (cwd: string) => decide(prompt("I need to merge some pdf files", cwd), { env: env() });
    expect(context(await ask(a))).toContain("pdf-merge");
    expect(await ask(a)).toBeNull();
    expect(context(await ask(b))).toContain("pdf-merge");
  });
});

describe("main: fail-open (AC-027)", () => {
  const run = async (stdin: string, deps = { env: env() } as Parameters<typeof main>[1]) => {
    let out = "";
    const code = await main({ stdin, stdout: { write: (c: string) => ((out += c), true) } }, deps);
    return { code, out };
  };

  it("prints the JSON object and exits 0 when there is something to say", async () => {
    setLevel("contextual");
    const { code, out } = await run(JSON.stringify(prompt("I need to merge some pdf files")));
    expect(code).toBe(0);
    expect(JSON.parse(out).hookSpecificOutput.additionalContext).toContain("pdf-merge");
  });

  it.each([["invalid JSON", "{nope"], ["empty stdin", ""], ["another event", JSON.stringify({ hook_event_name: "SessionStart", prompt: "I need to merge pdf files" })], ["no prompt", JSON.stringify({ hook_event_name: "UserPromptSubmit" })], ["a non-object", "42"]])(
    "%s: exit 0, no output",
    async (_name, stdin) => {
      setLevel("contextual");
      expect(await run(stdin)).toEqual({ code: 0, out: "" });
    },
  );

  it("a missing catalog and a broken preferences file: exit 0, no output", async () => {
    setLevel("contextual");
    rmSync(join(dataDir, "index.db"));
    expect(await run(JSON.stringify(prompt("I need to merge some pdf files")))).toEqual({ code: 0, out: "" });
    writeFileSync(join(dataDir, "preferences.toml"), "this is = = not toml [[");
    expect(await run(JSON.stringify(prompt("I need to merge some pdf files")))).toEqual({ code: 0, out: "" });
  });

  it("gives up silently when the search takes longer than the budget", async () => {
    setLevel("contextual");
    const slow: Embedder = { model: "slow", embed: () => new Promise((resolve) => setTimeout(() => resolve([new Float32Array(1)]), 500)) };
    const started = Date.now();
    const result = await run(JSON.stringify(prompt("I need to merge some pdf files")), { env: env(), embedder: slow, budgetMs: 100 });
    expect(result).toEqual({ code: 0, out: "" });
    expect(Date.now() - started).toBeLessThan(450);
    await new Promise((resolve) => setTimeout(resolve, 900)); // let the abandoned search close its database before the temp dir goes
  });
});

describe("the real process (AC-027)", () => {
  const HOOK = join(import.meta.dirname, "..", "src", "hook.ts");
  const spawn = (stdin: string, extraEnv: Record<string, string> = {}) =>
    spawnSync(process.execPath, ["--no-warnings", HOOK], { input: stdin, encoding: "utf8", env: { ...process.env, OMT_DATA_DIR: dataDir, ...extraEnv }, timeout: 15_000 });

  it("reads stdin, prints the JSON and exits 0", () => {
    setLevel("contextual");
    const r = spawn(JSON.stringify(prompt("I need to merge some pdf files")));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext).toContain("pdf-merge");
    expect(r.stderr).toBe("");
  });

  it.each([["garbage on stdin", "not json at all"], ["empty stdin", ""]])("%s: exit 0 and nothing on stdout", (_n, stdin) => {
    setLevel("contextual");
    const r = spawn(stdin);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
  });

  it("on_request and a data dir with no catalog: exit 0 and nothing on stdout", () => {
    expect(spawn(JSON.stringify(prompt("I need to merge some pdf files"))).stdout).toBe("");
    const empty = mkdtempSync(join(tmpdir(), "omt-hook-empty-"));
    try {
      const r = spawn(JSON.stringify(prompt("I need to merge some pdf files")), { OMT_DATA_DIR: empty });
      expect([r.status, r.stdout]).toEqual([0, ""]);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
