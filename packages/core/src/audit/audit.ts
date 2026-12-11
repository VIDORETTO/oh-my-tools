import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const AUDIT_DIR = "logs";
export const AUDIT_FILE = "audit.jsonl";
export const REDACTED = "[redacted]";

export interface AuditEntry {
  action: string;
  summary: string;
  details?: Record<string, unknown>;
}

export interface AuditOptions {
  clock?: () => Date;
}

const TOKEN_PATTERNS: readonly RegExp[] = [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, /\bsk-[A-Za-z0-9_-]{20,}\b/g];
const SECRET_KEY = /token|secret|password|passwd|api[_-]?key|authorization|credential/i;

function redactText(text: string): string {
  return TOKEN_PATTERNS.reduce((out, pattern) => out.replace(pattern, REDACTED), text);
}

function redact(value: unknown, key?: string): unknown {
  if (key !== undefined && SECRET_KEY.test(key) && value !== null && value !== undefined) return REDACTED;
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map((entry) => redact(entry));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v, k)]));
  }
  return value;
}

/** Appends one JSON line `{ ts, action, summary, details? }` to `<dataDir>/logs/audit.jsonl`, with secrets redacted (FR-012). */
export function appendAudit(dataDir: string, entry: AuditEntry, options: AuditOptions = {}): void {
  const clock = options.clock ?? (() => new Date());
  const line: Record<string, unknown> = { ts: clock().toISOString(), action: entry.action, summary: redactText(entry.summary) };
  if (entry.details !== undefined) line.details = redact(entry.details);
  const dir = join(dataDir, AUDIT_DIR);
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, AUDIT_FILE), `${JSON.stringify(line)}\n`, "utf8");
}
