/**
 * Golden set format (FR-023, FR-024, MASTER §19.1): TOML with one `[[query]]` per case.
 *
 *   version = 1                      # optional
 *   [[query]]
 *   text = "gravar a tela e gerar GIF"
 *   lang = "pt"                      # "pt" or "en"
 *   expect = ["gh:owner/repo#"]      # public capability ids; [] means `none`
 *   notes = "optional"
 *
 * Any problem is an `OmtError("golden_invalid")` naming the line and the field (AC-041),
 * so no metric is ever computed over a partially read set.
 */

import { readFileSync } from "node:fs";
import { parse, TomlError } from "smol-toml";
import { OmtError } from "../errors.ts";

export type GoldenLang = "pt" | "en";

export interface GoldenQuery {
  text: string;
  lang: GoldenLang;
  /** Expected public capability ids; empty for a `none` case. */
  expect: string[];
  notes?: string;
  /** Line of the `[[query]]` header, for reports. */
  line: number;
}

export interface GoldenSet {
  queries: GoldenQuery[];
}

const LANGS: readonly string[] = ["pt", "en"];
const QUERY_FIELDS = new Set(["text", "lang", "expect", "notes"]);
const TOP_FIELDS = new Set(["version", "query"]);
/** `<source>:<owner>/<repo>#<path>`, path possibly empty (repository card). */
const CAPABILITY_ID = /^[a-z][a-z0-9-]*:[^\s#/]+\/[^\s#]+#\S*$/;

export function loadGolden(path: string): GoldenSet {
  return parseGolden(readFileSync(path, "utf8"), path);
}

export function parseGolden(source: string, path = "golden.toml"): GoldenSet {
  const lines = new SourceLines(source);
  let document: Record<string, unknown>;
  try {
    document = parse(source) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof TomlError) {
      const reason = error.message.split("\n")[0]!.replace(/^Invalid TOML document:\s*/i, "");
      throw invalid(path, error.line, null, null, `invalid TOML: ${reason}`);
    }
    throw error;
  }

  for (const key of Object.keys(document)) {
    if (!TOP_FIELDS.has(key)) throw invalid(path, lines.topLevel(key), null, key, "unknown field");
  }
  if (document.version !== undefined && document.version !== 1) {
    throw invalid(path, lines.topLevel("version"), null, "version", "only version 1 is known");
  }
  const raw = document.query;
  if (raw === undefined || (Array.isArray(raw) && raw.length === 0)) {
    throw invalid(path, 1, null, "query", "the golden set has no [[query]] entries");
  }
  if (!Array.isArray(raw)) throw invalid(path, lines.topLevel("query"), null, "query", "must be written as [[query]] tables");

  const seen = new Map<string, number>();
  const queries = raw.map((entry, index): GoldenQuery => {
    const n = index + 1;
    const at = (field: string | null) => lines.queryField(index, field);
    const fail = (field: string, reason: string) => invalid(path, at(field), n, field, reason);
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) throw invalid(path, at(null), n, null, "must be a table");
    const query = entry as Record<string, unknown>;

    const text = query.text;
    if (typeof text !== "string" || text.trim() === "") throw fail("text", text === undefined ? "required string is missing" : "must be a non-empty string");
    const key = text.trim().toLowerCase();
    const previous = seen.get(key);
    if (previous !== undefined) throw fail("text", `repeats query ${previous}`);
    seen.set(key, n);

    const lang = query.lang;
    if (lang === undefined) throw fail("lang", 'required, "pt" or "en"');
    if (typeof lang !== "string" || !LANGS.includes(lang)) throw fail("lang", 'must be "pt" or "en"');

    const expected = query.expect;
    if (expected === undefined) throw fail("expect", 'required list of capability ids, [] for none');
    if (!Array.isArray(expected)) throw fail("expect", 'must be a list of capability ids, e.g. ["gh:owner/repo#"] or [] for none');
    for (const id of expected) {
      if (typeof id !== "string" || !CAPABILITY_ID.test(id)) throw fail("expect", `${JSON.stringify(id)} is not a capability id such as "gh:owner/repo#path"`);
    }

    const notes = query.notes;
    if (notes !== undefined && typeof notes !== "string") throw fail("notes", "must be a string");

    for (const field of Object.keys(query)) if (!QUERY_FIELDS.has(field)) throw fail(field, "unknown field");

    const result: GoldenQuery = { text: text.trim(), lang: lang as GoldenLang, expect: [...(expected as string[])], line: at(null) };
    if (notes !== undefined) result.notes = notes;
    return result;
  });
  return { queries };
}

function invalid(path: string, line: number, query: number | null, field: string | null, reason: string): OmtError {
  const where = [query === null ? null : `query ${query}`, field === null ? null : `field "${field}"`].filter((part) => part !== null).join(", ");
  return new OmtError("golden_invalid", `${path}:${line}: ${where === "" ? "" : `${where}: `}${reason}`, { hint: "fix the golden set file" });
}

/** Maps parsed values back to source lines: TOML parsers keep no positions. */
class SourceLines {
  private readonly lines: string[];
  private readonly headers: number[] = [];

  constructor(source: string) {
    this.lines = source.replace(/\r\n?/g, "\n").split("\n");
    this.lines.forEach((line, i) => {
      if (/^\s*\[\[\s*query\s*\]\]/.test(line)) this.headers.push(i + 1);
    });
  }

  /** Line of a top-level key, or 1. */
  topLevel(field: string): number {
    const end = this.headers[0] ?? this.lines.length + 1;
    return this.find(field, 1, end) ?? 1;
  }

  /** Line of `field` inside the `index`-th `[[query]]`, else its header line. */
  queryField(index: number, field: string | null): number {
    const header = this.headers[index] ?? 1;
    if (field === null) return header;
    const end = this.headers[index + 1] ?? this.lines.length + 1;
    return this.find(field, header + 1, end) ?? header;
  }

  private find(field: string, from: number, to: number): number | null {
    const name = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`^\\s*(?:${name}|"${name}"|'${name}')\\s*=`);
    for (let line = from; line < to; line++) {
      const text = this.lines[line - 1];
      if (text === undefined) break;
      if (/^\s*\[/.test(text)) break;
      if (pattern.test(text)) return line;
    }
    return null;
  }
}
