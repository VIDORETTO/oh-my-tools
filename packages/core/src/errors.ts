/**
 * Stable error codes. Callers (CLI, MCP, extensions) branch on `code`,
 * never on `message`. Add new codes; never rename or reuse existing ones.
 */
export type OmtErrorCode =
  | "catalog_missing"
  | "catalog_too_new"
  | "config_invalid"
  | "not_implemented"
  | "write_blocked"
  | "auth_missing"
  | "auth_failed"
  | "source_missing"
  | "source_failed"
  | "invalid_input"
  | "golden_invalid";

export interface OmtErrorOptions {
  hint?: string;
  cause?: unknown;
}

/** The only error type the library throws on purpose. It never writes output or exits. */
export class OmtError extends Error {
  readonly code: OmtErrorCode;
  readonly hint: string | undefined;

  constructor(code: OmtErrorCode, message: string, options: OmtErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "OmtError";
    this.code = code;
    this.hint = options.hint;
  }
}

export function isOmtError(value: unknown): value is OmtError {
  return value instanceof OmtError;
}
