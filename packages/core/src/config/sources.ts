import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parse, TomlError } from "smol-toml";
import type { CapabilityOrigin } from "../catalog.ts";
import { OmtError } from "../errors.ts";
import type { ForkPolicy } from "../sync/reconcile.ts";

/** A source the user can turn on or off. Only sources with an adapter are listed (FR-007). */
export type SourceKey = "owned" | "starred";

export interface SourceChoice {
  key: SourceKey;
  /** Plain-language label for `omt init` and `omt config`. */
  label: string;
  hint: string;
  /** Origins hidden from `find` while the source is off. */
  origins: readonly CapabilityOrigin[];
}

/** Sources backed by the GitHub adapter. Local folders and catalogs have no adapter yet, so they are not offered. */
export const AVAILABLE_SOURCES: readonly SourceChoice[] = [
  {
    key: "owned",
    label: "My GitHub repositories",
    hint: "the repositories in your account, including forks",
    // A designated toolkit stays visible: it was chosen on its own.
    origins: ["owned", "external"],
  },
  {
    key: "starred",
    label: "Repositories I starred",
    hint: "other people's projects you marked with a star",
    origins: ["starred"],
  },
];

export const FORK_POLICIES: readonly ForkPolicy[] = ["when_ahead", "always", "never"];

/** Contents of `config.toml`. Every choice can be changed later (FR-007). */
export interface OmtConfig {
  sources: Record<SourceKey, boolean>;
  /** `owner/repo` of the repositories designated as toolkit (FR-004); empty is a normal setup. */
  toolkits: string[];
  /**
   * Stable node id of each toolkit, keyed by lower-cased `owner/repo`; written by sync the first time it sees the
   * repository, so a rename or transfer keeps the toolkit (FD-011). Absent in older files: matching falls back to the name.
   */
  toolkitIds?: Record<string, string>;
  forks: { countAsOwned: ForkPolicy };
  /** Search settings; absent means the defaults (vectors on when the model is installed). */
  index?: { vectors: boolean };
}

export const DEFAULT_CONFIG: OmtConfig = {
  sources: { owned: true, starred: true },
  toolkits: [],
  forks: { countAsOwned: "when_ahead" },
};

const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** `owner/repo` as GitHub writes it; returns null when the text is not a repository name. */
export function parseRepoName(text: string): string | null {
  const name = text.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  return REPO_NAME.test(name) ? name : null;
}

/** Adds names once each, case-insensitively, keeping the first spelling (AC-006). */
export function mergeToolkits(current: readonly string[], added: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const name of [...current, ...added]) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function invalid(path: string, field: string, message: string): OmtError {
  return new OmtError("config_invalid", `${path}: \`${field}\` ${message}. Fix the file or run \`omt init\` again.`, { hint: "omt init" });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads `config.toml`; null when there is none yet. Missing fields take the recommended defaults. */
export function loadConfig(path: string): OmtConfig | null {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  let data: Record<string, unknown>;
  try {
    data = parse(text);
  } catch (error) {
    const line = error instanceof TomlError ? ` (line ${error.line})` : "";
    throw new OmtError("config_invalid", `${path} is not valid TOML${line}. Fix the file or run \`omt init\` again.`, { hint: "omt init", cause: error });
  }

  const config: OmtConfig = { sources: { ...DEFAULT_CONFIG.sources }, toolkits: [], forks: { ...DEFAULT_CONFIG.forks } };

  const sources = data["sources"];
  if (sources !== undefined) {
    if (!isRecord(sources)) throw invalid(path, "sources", "must be a table");
    for (const choice of AVAILABLE_SOURCES) {
      const value = sources[choice.key];
      if (value === undefined) continue;
      if (typeof value !== "boolean") throw invalid(path, `sources.${choice.key}`, "must be true or false");
      config.sources[choice.key] = value;
    }
  }

  const toolkits = data["toolkits"];
  if (toolkits !== undefined) {
    if (!Array.isArray(toolkits)) throw invalid(path, "toolkits", "must be a list of \"owner/repo\" names");
    const names: string[] = [];
    for (const item of toolkits) {
      const name = typeof item === "string" ? parseRepoName(item) : null;
      if (name === null) throw invalid(path, "toolkits", `has ${JSON.stringify(item)}, which is not an "owner/repo" name`);
      names.push(name);
    }
    config.toolkits = mergeToolkits([], names);
  }

  const ids = data["toolkit_ids"];
  if (ids !== undefined) {
    if (!isRecord(ids)) throw invalid(path, "toolkit_ids", "must be a table of \"owner/repo\" = node id");
    const known = new Set(config.toolkits.map((name) => name.toLowerCase()));
    const pinned: Record<string, string> = {};
    for (const [name, nodeId] of Object.entries(ids)) {
      if (typeof nodeId !== "string" || nodeId === "") throw invalid(path, `toolkit_ids.${name}`, "must be a node id (text)");
      // An id whose toolkit is no longer listed is stale: dropped, never applied.
      if (known.has(name.toLowerCase())) pinned[name.toLowerCase()] = nodeId;
    }
    if (Object.keys(pinned).length > 0) config.toolkitIds = pinned;
  }

  const forks = data["forks"];
  if (forks !== undefined) {
    if (!isRecord(forks)) throw invalid(path, "forks", "must be a table");
    const policy = forks["count_as_owned"];
    if (policy !== undefined) {
      if (typeof policy !== "string" || !(FORK_POLICIES as readonly string[]).includes(policy)) {
        throw invalid(path, "forks.count_as_owned", `must be one of ${FORK_POLICIES.map((p) => `"${p}"`).join(", ")}`);
      }
      config.forks.countAsOwned = policy as ForkPolicy;
    }
  }
  const index = data["index"];
  if (index !== undefined) {
    if (!isRecord(index)) throw invalid(path, "index", "must be a table");
    const vectors = index["vectors"];
    if (vectors !== undefined) {
      if (typeof vectors !== "boolean") throw invalid(path, "index.vectors", "must be true or false");
      config.index = { vectors };
    }
  }
  return config;
}

/** The TOML text written by `saveConfig`: readable, commented, one value per line (AC-003). */
export function formatConfig(config: OmtConfig): string {
  const toolkits = config.toolkits.map((name) => JSON.stringify(name)).join(", ");
  // Only ids of toolkits still listed are kept: removing a toolkit forgets its id.
  const listed = new Set(config.toolkits.map((name) => name.toLowerCase()));
  const ids = Object.entries(config.toolkitIds ?? {}).filter(([name]) => listed.has(name));
  return [
    "# oh-my-tools settings. Written by `omt init`; change them with `omt config` or by hand.",
    "",
    "# Your own toolkit repositories (\"owner/repo\"). Leave empty if you have none.",
    `toolkits = [${toolkits}]`,
    "",
    "# Where your tools come from. Turning a source off hides it from `omt find`; nothing is deleted.",
    "[sources]",
    `owned = ${String(config.sources.owned)}    # my GitHub repositories`,
    `starred = ${String(config.sources.starred)}  # repositories I starred`,
    "",
    "[forks]",
    "# When a fork in your account counts as your own code: when_ahead (it has your commits), always or never.",
    `count_as_owned = ${JSON.stringify(config.forks.countAsOwned)}`,
    "",
    ...(ids.length === 0
      ? []
      : [
          "[toolkit_ids]",
          "# Written by `omt sync`: the stable id of each toolkit, so a renamed or transferred repository stays a toolkit.",
          ...ids.map(([name, nodeId]) => `${JSON.stringify(name)} = ${JSON.stringify(nodeId)}`),
          "",
        ]),
    ...(config.index === undefined
      ? []
      : [
          "[index]",
          "# Search by meaning with the local model (true), or by words only (false).",
          `vectors = ${String(config.index.vectors)}`,
          "",
        ]),
  ].join("\n");
}

/** Writes the whole file at once (temporary file, then rename), so a crash never leaves half a config. */
export function saveConfig(path: string, config: OmtConfig): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, formatConfig(config), "utf8");
  renameSync(temporary, path);
}

/** Origins `find` leaves out because their source is turned off (AC-004). */
export function hiddenOrigins(config: OmtConfig): Set<CapabilityOrigin> {
  const hidden = new Set<CapabilityOrigin>();
  for (const choice of AVAILABLE_SOURCES) {
    if (!config.sources[choice.key]) for (const origin of choice.origins) hidden.add(origin);
  }
  return hidden;
}
