import type { Command } from "commander";
import type { Catalog } from "@oh-my-tools/core";
import type { CliDeps, CliIo } from "../run.ts";
import { authCommand } from "./auth.ts";
import { configCommand } from "./config.ts";
import { doctorCommand } from "./doctor.ts";
import { evalCommand } from "./eval.ts";
import { findCommand } from "./find.ts";
import { initCommand } from "./init.ts";
import { installCommand } from "./install.ts";
import { mcpCommand } from "./mcp.ts";
import { noteCommand } from "./note.ts";
import { prefsCommand } from "./prefs.ts";
import { showCommand } from "./show.ts";
import { statusCommand } from "./status.ts";
import { syncCommand } from "./sync.ts";
import { uninstallCommand } from "./uninstall.ts";

export interface CommandContext {
  io: CliIo;
  deps: CliDeps;
  /** Lazily created catalog; commands never touch `process`. */
  catalog(): Catalog;
  /** Sets the exit code without printing (e.g. a metric below its minimum). */
  setExitCode(code: number): void;
  /** Reports a usage problem (exit code 2). */
  usageError(message: string): void;
  /** Reports an `OmtError` (JSON on stdout or text on stderr, exit code 1); rethrows anything else. */
  fail(error: unknown, options: { json: boolean }): void;
}

export interface CliCommand {
  register(program: Command, context: CommandContext): void;
}

/** One command per file in `commands/`; register new ones here. */
export const commands: readonly CliCommand[] = [initCommand, configCommand, findCommand, showCommand, authCommand, syncCommand, statusCommand, evalCommand, noteCommand, mcpCommand, installCommand, uninstallCommand, prefsCommand, doctorCommand];
