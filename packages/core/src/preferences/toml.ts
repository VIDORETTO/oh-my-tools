import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parse, TomlError } from "smol-toml";
import { formatIssues, invalid, PREFERENCES_FILE_VERSION, PreferenceSchema, type Preference } from "./schema.ts";

/** `preferences.toml`: `version = 1` and one `[[preference]]` per preference, in the shape of MASTER §14.5. */

const KEY_ORDER = ["id", "kind", "scope", "effect", "target", "weight", "level", "statement", "source", "created_by", "created_at"] as const;

function scalar(key: string, value: unknown): string {
  if (key === "created_at" && typeof value === "string") return value; // a bare TOML datetime
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => JSON.stringify(entry)).join(", ")}]`;
  if (typeof value === "object" && value !== null) {
    return `{ ${Object.entries(value)
      .map(([k, v]) => `${k} = ${scalar(k, v)}`)
      .join(", ")} }`;
  }
  return String(value);
}

export function formatPreferences(preferences: readonly Preference[]): string {
  const blocks = preferences.map((preference) => {
    const record = preference as Record<string, unknown>;
    const lines = KEY_ORDER.filter((key) => record[key] !== undefined).map((key) => `${key} = ${scalar(key, record[key])}`);
    return ["[[preference]]", ...lines].join("\n");
  });
  return [
    "# oh-my-tools preferences. Change them with `omt prefs` or by hand; `omt prefs explain` shows which one wins.",
    `version = ${PREFERENCES_FILE_VERSION}`,
    "",
    ...blocks.flatMap((block) => [block, ""]),
  ].join("\n");
}

/** Reads one file; none yet means no preferences. A bad file stops the search instead of silently dropping a `block`. */
export function readPreferencesFile(path: string): Preference[] {
  let source: string;
  try {
    source = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  let data: Record<string, unknown>;
  try {
    data = parse(source);
  } catch (error) {
    const line = error instanceof TomlError ? ` (line ${error.line})` : "";
    throw invalid(`${path} is not valid TOML${line}. Fix the file or remove the broken entry.`);
  }
  const version = data["version"];
  if (version !== undefined && version !== PREFERENCES_FILE_VERSION) throw invalid(`${path}: \`version\` must be ${PREFERENCES_FILE_VERSION}.`);
  const entries = data["preference"];
  if (entries === undefined) return [];
  if (!Array.isArray(entries)) throw invalid(`${path}: \`preference\` must be a list of [[preference]] tables.`);
  return entries.map((entry, index) => {
    const raw = typeof entry === "object" && entry !== null ? { ...(entry as Record<string, unknown>) } : entry;
    if (typeof raw === "object" && raw !== null && (raw as { created_at?: unknown }).created_at instanceof Date) {
      (raw as { created_at: unknown }).created_at = ((raw as { created_at: Date }).created_at).toISOString();
    }
    const result = PreferenceSchema.safeParse(raw);
    if (!result.success) throw invalid(`${path}: preference #${index + 1} is invalid: ${formatIssues(result.error)}.`);
    return result.data;
  });
}

/** Whole file at once (temporary file, then rename), so a crash never leaves half a file. */
export function writePreferencesFile(path: string, preferences: readonly Preference[]): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, formatPreferences(preferences), "utf8");
  renameSync(temporary, path);
}
