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
  | "golden_invalid"
  | "rate_limited"
  | "sync_in_progress"
  | "capability_not_found"
  | "preference_invalid"
  | "preference_conflict";

export interface OmtErrorOptions {
  hint?: string;
  cause?: unknown;
  /** `rate_limited`: how long the source asked to wait, from `retry-after` or `x-ratelimit-reset`. */
  retryAfterMs?: number;
  /** `capability_not_found`: existing ids close to the one asked (AC-035). */
  suggestions?: readonly string[];
}

/** The only error type the library throws on purpose. It never writes output or exits. */
export class OmtError extends Error {
  readonly code: OmtErrorCode;
  readonly hint: string | undefined;
  readonly retryAfterMs: number | undefined;
  readonly suggestions: readonly string[] | undefined;

  constructor(code: OmtErrorCode, message: string, options: OmtErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "OmtError";
    this.code = code;
    this.hint = options.hint;
    this.retryAfterMs = options.retryAfterMs;
    this.suggestions = options.suggestions;
  }
}

export function isOmtError(value: unknown): value is OmtError {
  return value instanceof OmtError;
}
