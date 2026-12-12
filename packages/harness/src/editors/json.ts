import { applyEdits, getNodeValue, modify, parse, parseTree, findNodeAtLocation, printParseErrorCode, type ParseError } from "jsonc-parser";

/** Path into a JSON document: object keys and array indexes. */
export type JsonPath = (string | number)[];

const PARSE_OPTIONS = { allowTrailingComma: true, disallowComments: false } as const;

/** Parses JSON or JSONC (comments and trailing commas allowed). Never throws; syntax problems come back in `errors`. */
export function parseJsonc(text: string): { value: unknown; errors: string[] } {
  const errors: ParseError[] = [];
  const value: unknown = parse(text, errors, PARSE_OPTIONS);
  return { value, errors: errors.map((e) => `${printParseErrorCode(e.error)} at offset ${e.offset}`) };
}

/** Reads the value at `path`, or `undefined` when absent or when the text does not parse. */
export function getJsonValue(text: string, path: JsonPath): unknown {
  const root = parseTree(text, [], PARSE_OPTIONS);
  if (root === undefined) return undefined;
  const node = path.length === 0 ? root : findNodeAtLocation(root, path);
  return node === undefined ? undefined : getNodeValue(node);
}

function formatting(text: string): { insertSpaces: boolean; tabSize: number; eol: string } {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const indent = /^([ \t]+)\S/m.exec(text)?.[1];
  if (indent === undefined) return { insertSpaces: true, tabSize: 2, eol };
  if (indent.startsWith("\t")) return { insertSpaces: false, tabSize: 1, eol };
  return { insertSpaces: true, tabSize: indent.length, eol };
}

const squash = (text: string): string => text.replace(/\s/g, "");

function edit(text: string, path: JsonPath, value: unknown, insertion = false): string {
  const format = formatting(text);
  if (text.trim() === "") {
    if (value === undefined) return text;
    const nested = path.reduceRight<unknown>((inner, key) => (typeof key === "number" ? [inner] : { [key]: inner }), value);
    return `${JSON.stringify(nested, null, format.insertSpaces ? format.tabSize : "\t")}${format.eol}`.replace(/\n/g, format.eol);
  }
  const existed = insertion ? false : getJsonValue(text, path) !== undefined;
  let edits = modify(text, path, value, { formattingOptions: format, isArrayInsertion: insertion });
  // Pretty-printing may only re-indent: if it would reflow other text (comments, trailing commas), insert compactly instead.
  const reflows = edits.some((e) => !squash(e.content).includes(squash(text.slice(e.offset, e.offset + e.length))));
  if (!existed && value !== undefined && reflows) edits = modify(text, path, value, { isArrayInsertion: insertion });
  return applyEdits(text, edits);
}

/** Sets `path` to `value`, touching nothing else: comments, trailing commas, key order and line endings survive. */
export function setJsonValue(text: string, path: JsonPath, value: unknown): string {
  return edit(text, path, value);
}

/** Removes the key at `path`; a missing path returns the text unchanged. */
export function removeJsonValue(text: string, path: JsonPath): string {
  if (getJsonValue(text, path) === undefined) return text;
  return edit(text, path, undefined);
}

/** Appends `value` to the array at `path` (created when absent), touching nothing else. */
export function appendJsonItem(text: string, path: JsonPath, value: unknown): string {
  const current = getJsonValue(text, path);
  if (!Array.isArray(current)) return edit(text, path, [value]);
  return edit(text, [...path, current.length], value, true);
}

/** Removes the array element at `index`; a missing element returns the text unchanged. */
export function removeJsonItem(text: string, path: JsonPath, index: number): string {
  return removeJsonValue(text, [...path, index]);
}
