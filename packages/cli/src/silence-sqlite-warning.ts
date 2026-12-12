/**
 * Side-effect module, the first import of `bin.ts` (the rest of the CLI is imported dynamically after it, because
 * Node loads a statically imported `node:sqlite` at link time, before any module body runs). Drops only Node's
 * "SQLite is an experimental feature" ExperimentalWarning (FD-003) and forwards every other warning untouched.
 * Unlike `process.removeAllListeners("warning")` it keeps Node's own warning printer, and unlike
 * `process.noDeprecation` it is scoped to this one warning. Harness configs also pass
 * `--disable-warning=ExperimentalWarning` to the `node` they launch (MCP server and hook), which needs no code at all.
 */
const emitWarning = process.emitWarning;

process.emitWarning = function patchedEmitWarning(this: unknown, warning: string | Error, ...rest: unknown[]): void {
  const first = rest[0];
  const type = typeof first === "string" ? first : typeof first === "object" && first !== null ? (first as { type?: string }).type : undefined;
  const name = type ?? (warning instanceof Error ? warning.name : undefined);
  const message = typeof warning === "string" ? warning : warning.message;
  if (name === "ExperimentalWarning" && /\bSQLite\b/i.test(message)) return;
  (emitWarning as (...args: unknown[]) => void).call(process, warning, ...rest);
} as typeof process.emitWarning;
