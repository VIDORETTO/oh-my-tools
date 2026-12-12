import { readFileSync } from "node:fs";
import { Command, CommanderError } from "commander";
import { createCatalog, isOmtError, type Catalog } from "@oh-my-tools/core";
import type { ExecFn as HarnessExecFn, HarnessFs, McpCommand, ProactivitySeam } from "@oh-my-tools/harness";
import type { ExecFn, KeyringStore } from "@oh-my-tools/source-github/credentials";
import { commands, type CommandContext } from "./commands/registry.ts";
import type { SearchModelInstaller } from "./commands/init.ts";
import type { Prompter } from "./prompter.ts";

/** This package's own version; `../package.json` is the package root from both `src/` and `dist/`. */
const VERSION: string = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

export interface Writable {
  write(chunk: string): unknown;
}

export interface CliIo {
  stdout: Writable;
  stderr: Writable;
}

/** Wiring for `omt install` / `omt uninstall`. Real home, file system, `claude` process and bin path by default; tests inject all of them (OT-004). */
export interface HarnessDeps {
  home?: string;
  fs?: HarnessFs;
  exec?: HarnessExecFn;
  /** How harnesses must launch the omt MCP server. */
  mcp?: McpCommand;
  /** Text of the skill to install. */
  skill?: string;
  /** How Claude Code must launch the proactive hook (`--proactive`). */
  hook?: McpCommand;
  /** The proactivity preference behind `--proactive`; the core preference store by default. */
  proactivity?: ProactivitySeam;
}

export interface CliDeps {
  /** Environment for data-dir resolution; defaults to `process.env`. */
  env?: Record<string, string | undefined>;
  /** Working directory that decides the project (for `find` and `prefs`); defaults to `process.cwd()`. */
  cwd?: string;
  createCatalog?: typeof createCatalog;
  /** GitHub wiring; real `gh`, OS vault and network by default. */
  github?: { exec?: ExecFn; keyring?: KeyringStore; fetch?: typeof globalThis.fetch };
  /** Reads a secret (e.g. a token piped to `--with-token`); defaults to all of stdin. */
  readSecret?: () => Promise<string>;
  /** Answers the `omt init` questions; the terminal (`@clack/prompts`) by default. */
  prompter?: Prompter;
  /** Search model download for `omt init` (OT-012); `@oh-my-tools/embeddings` by default. */
  models?: SearchModelInstaller;
  /** Harness installation wiring (`omt install`); the real machine by default. */
  harness?: HarnessDeps;
}

/** Stable exit codes (FR-020). */
export const EXIT = { ok: 0, failure: 1, usage: 2 } as const;

/** Runs `omt` in-process. `bin.ts` is the only place that touches `process`. */
export async function run(argv: readonly string[], io: CliIo, deps: CliDeps = {}): Promise<number> {
  let exitCode: number = EXIT.ok;
  let catalog: Catalog | undefined;
  const factory = deps.createCatalog ?? createCatalog;

  const context: CommandContext = {
    io,
    deps,
    catalog: () => (catalog ??= factory({ env: deps.env ?? process.env })),
    setExitCode(code) {
      exitCode = code;
    },
    usageError(message) {
      io.stderr.write(`error: ${message}\n`);
      exitCode = EXIT.usage;
    },
    fail(error, { json }) {
      if (!isOmtError(error)) throw error;
      if (json) {
        const extra = { ...(error.hint ? { hint: error.hint } : {}), ...(error.suggestions ? { suggestions: error.suggestions } : {}) };
        const payload = { error: { code: error.code, message: error.message, ...extra } };
        io.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      } else {
        io.stderr.write(`error: ${error.message}\n`);
      }
      exitCode = EXIT.failure;
    },
  };

  const program = new Command("omt")
    .description("Find the tools you already have, by goal.")
    .version(VERSION, "-V, --version", "print the omt version")
    .exitOverride()
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    });
  for (const command of commands) command.register(program, context);

  try {
    await program.parseAsync([...argv], { from: "user" });
  } catch (error) {
    if (error instanceof CommanderError) {
      return error.code === "commander.helpDisplayed" || error.code === "commander.version" ? EXIT.ok : EXIT.usage;
    }
    io.stderr.write(`unexpected error: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT.failure;
  }
  return exitCode;
}
