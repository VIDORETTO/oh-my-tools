import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveDataDir } from "@oh-my-tools/core/paths";
import type { Embedder } from "@oh-my-tools/core";

/**
 * `omt` hook for Claude Code `UserPromptSubmit` (opt-in, Q-17): `node hook.ts` reads the hook JSON on stdin and,
 * when proactivity is `contextual` or `proactive` and the catalog has something relevant, prints one JSON object whose
 * `additionalContext` states the matches as facts. Everything else is silence: any error, bad input or a search over
 * the time budget ends in exit 0 with no output (fail-open, FR-018). Core is loaded lazily, after the cheap checks.
 */

/** Hard limit for the whole decision; Claude Code's own timeout for the hook is 5 s. */
export const HOOK_BUDGET_MS = 1000;
const PROMPT_MAX_CHARS = 400;
const HARNESS = "claude-code";

export interface HookDeps {
  /** For data-dir resolution (`OMT_DATA_DIR`); defaults to `process.env`. */
  env?: Record<string, string | undefined>;
  now?: () => Date;
  /** Lexical search by default: loading the embedding model would cost more than the latency budget allows (S4). Tests inject one. */
  embedder?: Embedder | null;
  budgetMs?: number;
}

export interface HookOutput {
  hookSpecificOutput: { hookEventName: "UserPromptSubmit"; additionalContext: string };
}

interface HookInput {
  hook_event_name?: unknown;
  prompt?: unknown;
  cwd?: unknown;
}

/** True when a global or project preferences file mentions proactivity; without it the level is the default `on_request`. */
function mayBeProactive(dataDir: string, cwd: string | undefined): boolean {
  const mentions = (file: string): boolean => {
    try {
      return readFileSync(file, "utf8").includes("proactivity");
    } catch {
      return false;
    }
  };
  if (mentions(join(dataDir, "preferences.toml"))) return true;
  if (cwd === undefined) return false;
  for (let dir = cwd; ; dir = dirname(dir)) {
    const file = join(dir, ".oh-my-tools", "preferences.toml");
    if (existsSync(file) && mentions(file)) return true;
    if (dirname(dir) === dir) return false;
  }
}

/** The decision, as a pure function of the input and the injected seams. May throw: `main` makes that silent. */
export async function decide(input: unknown, deps: HookDeps = {}): Promise<HookOutput | null> {
  if (typeof input !== "object" || input === null) return null;
  const { hook_event_name: event, prompt, cwd } = input as HookInput;
  if (event !== "UserPromptSubmit" || typeof prompt !== "string" || prompt.trim() === "") return null;
  const dir = typeof cwd === "string" && cwd !== "" ? cwd : undefined;
  const dataDir = resolveDataDir({ env: deps.env ?? process.env });
  if (!mayBeProactive(dataDir, dir)) return null;

  const core = await import("@oh-my-tools/core");
  const project = dir === undefined ? null : core.resolveProject(dir);
  const level = core.createPreferenceStore({ dataDir, project }).resolveEffective().proactivity.level;
  const goal = prompt.trim().slice(0, PROMPT_MAX_CHARS);
  if (!core.wantsSuggestion(level, goal)) return null;

  const catalog = core.createCatalog({ dataDir, embedder: deps.embedder ?? null });
  const result = await catalog.find({ goal, limit: 5 }, { project, strict: true });
  const feedback = core.createFeedback({ dataDir, ...(deps.now === undefined ? {} : { clock: deps.now }) });
  const events = feedback.listEvents({ project: project?.id ?? null, limit: 200 });
  const picked = core.selectSuggestions({ level, mode: result.mode, items: result.items, events, now: (deps.now ?? (() => new Date()))() });
  const text = core.formatHookContext(picked);
  if (text === "") return null;

  try {
    for (const item of picked) {
      feedback.recordEvent({ type: "suggested", capabilityId: item.id, harness: HARNESS, ...(project === null ? {} : { project: project.id }) });
    }
  } catch {
    // The suggestion still stands; a failed record only means it may come again.
  }
  return { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: text } };
}

export interface HookIo {
  /** The whole of stdin. */
  stdin: string;
  stdout: { write(chunk: string): unknown };
}

/** Never throws and always returns 0: a hook problem must not get in the user's way. */
export async function main(io: HookIo, deps: HookDeps = {}): Promise<number> {
  try {
    const input: unknown = JSON.parse(io.stdin);
    let timer: NodeJS.Timeout | undefined;
    const budget = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), deps.budgetMs ?? HOOK_BUDGET_MS);
    });
    try {
      const output = await Promise.race([decide(input, deps), budget]);
      if (output !== null) io.stdout.write(`${JSON.stringify(output)}\n`);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // fail-open
  }
  return 0;
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += (chunk as Buffer).length;
    if (size > 1_000_000) return "";
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

if (import.meta.main) {
  let out = "";
  const code = await main({ stdin: await readStdin(), stdout: { write: (chunk) => ((out += chunk), true) } });
  // Exit once stdout is flushed: a search that outlived the budget must not keep the process (and Claude Code) waiting.
  process.stdout.write(out, () => process.exit(code));
}
