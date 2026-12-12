import { getJsonValue, parseJsonc, removeJsonValue, setJsonValue, type JsonPath } from "./json.ts";
import type { ConfigEditor } from "../config-adapter.ts";
import type { HarnessContext } from "../types.ts";

export interface JsonEntrySpec {
  /** Where a new entry goes. */
  path(text: string | undefined): JsonPath;
  /** Older locations an existing entry may sit in (found, replaced on update). */
  legacyPaths?: JsonPath[];
  desired(ctx: HarnessContext): unknown;
}

/** A `ConfigEditor` for harnesses whose config is JSON or JSONC with the server under a key path. */
export function jsonEntryEditor(spec: JsonEntrySpec): ConfigEditor {
  const lookup = (text: string | undefined): { path: JsonPath; value: unknown } | undefined => {
    if (text === undefined) return undefined;
    for (const path of [spec.path(text), ...(spec.legacyPaths ?? [])]) {
      const value = getJsonValue(text, path);
      if (value !== undefined) return { path, value };
    }
    return undefined;
  };
  return {
    keyPath: (text) => spec.path(text),
    problem(text) {
      if (text.trim() === "") return undefined;
      const { errors, value } = parseJsonc(text);
      if (errors.length > 0) return errors[0];
      return value !== null && typeof value === "object" && !Array.isArray(value) ? undefined : "the top level is not an object";
    },
    current: (text) => lookup(text)?.value,
    desired: (ctx) => spec.desired(ctx),
    write(text, ctx, replace) {
      let next = text ?? "";
      const found = lookup(next);
      if (replace && found !== undefined) next = removeJsonValue(next, found.path);
      return setJsonValue(next, spec.path(next), spec.desired(ctx));
    },
    valueAt: (text, record) => getJsonValue(text, record.keyPath),
    strip: (text, record) => removeJsonValue(text, record.keyPath),
  };
}
