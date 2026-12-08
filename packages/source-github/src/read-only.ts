import { OmtError } from "@oh-my-tools/core";

export type GraphQLOperationType = "query" | "mutation" | "subscription";

const READ_METHODS = new Set(["GET", "HEAD"]);
const OPERATION_KEYWORDS = new Set<string>(["query", "mutation", "subscription"]);
const OPENERS: Record<string, string> = { "{": "}", "(": ")", "[": "]" };
const CLOSERS = new Set(Object.values(OPENERS));

/**
 * Lists the operation types declared in a GraphQL document by tokenizing it
 * (comments and strings are skipped, so `"mutation"` inside a string does not count).
 * Returns `null` for anything that is not a well-formed executable document.
 */
export function graphqlOperationTypes(document: string): GraphQLOperationType[] | null {
  const types: GraphQLOperationType[] = [];
  const stack: string[] = [];
  let expectingDefinition = true;
  let definitions = 0;
  let i = 0;

  while (i < document.length) {
    const char = document[i]!;
    if (/[\s,﻿]/.test(char)) {
      i++;
    } else if (char === "#") {
      while (i < document.length && document[i] !== "\n" && document[i] !== "\r") i++;
    } else if (document.startsWith('"""', i)) {
      const end = findBlockStringEnd(document, i + 3);
      if (end < 0) return null;
      i = end + 3;
    } else if (char === '"') {
      const end = findStringEnd(document, i + 1);
      if (end < 0) return null;
      i = end + 1;
    } else if (char in OPENERS) {
      if (stack.length === 0 && expectingDefinition) {
        if (char !== "{") return null;
        types.push("query"); // `{ … }` shorthand
        definitions++;
        expectingDefinition = false;
      }
      stack.push(OPENERS[char]!);
      i++;
    } else if (CLOSERS.has(char)) {
      if (stack.pop() !== char) return null;
      if (stack.length === 0 && char === "}") expectingDefinition = true;
      i++;
    } else if (/[A-Za-z_]/.test(char)) {
      let end = i + 1;
      while (end < document.length && /\w/.test(document[end]!)) end++;
      const name = document.slice(i, end);
      if (stack.length === 0 && expectingDefinition) {
        if (OPERATION_KEYWORDS.has(name)) types.push(name as GraphQLOperationType);
        else if (name !== "fragment") return null;
        definitions++;
        expectingDefinition = false;
      }
      i = end;
    } else {
      i++; // punctuation and numbers: `:`, `$`, `@`, `!`, `=`, `...`, digits
    }
  }

  if (stack.length > 0 || !expectingDefinition || definitions === 0) return null;
  return types;
}

function findStringEnd(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === '"') return i;
    else if (text[i] === "\n") return -1;
  }
  return -1;
}

function findBlockStringEnd(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text.startsWith('\\"""', i)) i += 3;
    else if (text.startsWith('"""', i)) return i;
  }
  return -1;
}

interface RequestShape {
  method?: string;
  url?: string;
  query?: unknown;
  data?: unknown;
}

function isGraphQLEndpoint(url: string): boolean {
  return /\/graphql\/?$/.test(url.split("?")[0] ?? "");
}

/**
 * Throws `write_blocked` unless the request only reads: REST GET/HEAD, or
 * `POST /graphql` whose document contains only query operations.
 */
export function assertReadOnlyRequest(options: RequestShape): void {
  const method = (options.method ?? "GET").toUpperCase();
  const url = options.url ?? "";
  if (READ_METHODS.has(method)) return;

  if (method === "POST" && isGraphQLEndpoint(url)) {
    const document =
      typeof options.query === "string"
        ? options.query
        : typeof options.data === "object" && options.data !== null
          ? (options.data as { query?: unknown }).query
          : undefined;
    const types = typeof document === "string" ? graphqlOperationTypes(document) : null;
    if (types !== null && types.length > 0 && types.every((type) => type === "query")) return;
    throw new OmtError("write_blocked", "oh-my-tools only reads from GitHub: this GraphQL request is not a read-only query, so it was not sent.");
  }

  throw new OmtError("write_blocked", `oh-my-tools only reads from GitHub: ${method} ${url} was not sent.`);
}

interface HookHost {
  hook: { before(name: "request", fn: (options: RequestShape) => void): void };
}

/** Installs the guard below every caller (OT-001). */
export function installReadOnlyGuard(octokit: HookHost): void {
  octokit.hook.before("request", (options) => assertReadOnlyRequest(options));
}
