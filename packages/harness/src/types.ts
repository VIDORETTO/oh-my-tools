/** File system seam: every path is absolute; tests point it at a temp directory standing in for the home. */
export interface HarnessFs {
  /** File content, or `undefined` when the file does not exist. */
  readFile(path: string): Buffer | undefined;
  /** Atomic write (temp file + rename); creates parent directories. */
  writeFile(path: string, data: string | Uint8Array): void;
  /** Deletes a file; no error when it is already gone. */
  removeFile(path: string): void;
  /** Deletes a directory only when it is empty; returns whether it was deleted. */
  removeDirIfEmpty(path: string): boolean;
  /** True for an existing file or directory. */
  exists(path: string): boolean;
  /** True for an existing directory. */
  isDirectory(path: string): boolean;
  mtimeMs(path: string): number | undefined;
}

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Process seam. Resolves with the exit code (non-zero is a value, not an error) and
 * rejects only when the program cannot be started (e.g. not on PATH).
 */
export type ExecFn = (command: string, args: string[]) => Promise<ExecResult>;

/** How a harness must launch the omt MCP server (OT-006: absolute paths, never a bare `omt`). */
export interface McpCommand {
  command: string;
  args: string[];
}

export interface HarnessContext {
  /** The user's home directory (real one only at the outermost CLI layer). */
  home: string;
  /** omt's data directory: holds `install-manifest.json` and `backups/`. */
  dataDir: string;
  fs: HarnessFs;
  exec: ExecFn;
  mcp: McpCommand;
  /** Text of the universal `SKILL.md` to install. */
  skill: string;
  /** Extra directories adapters may write into besides `home` and `dataDir` (e.g. `$CODEX_HOME`). */
  extraRoots?: string[];
  clock?: () => Date;
  /** Environment for harness-specific overrides (`CODEX_HOME`, `PI_CODING_AGENT_DIR`, `XDG_CONFIG_HOME`); empty by default. */
  env?: Record<string, string | undefined>;
  /** How Claude Code must launch the proactive hook (`node <abs>/hook.ts`); only needed for `--proactive`. */
  hook?: McpCommand;
  /** The global proactivity preference, owned by the CLI layer (core preferences); only needed for `--proactive`. */
  proactivity?: ProactivitySeam;
  /** `process.platform` of the machine the harness runs on; defaults to the current one. */
  platform?: string;
}

/** The one preference `--proactive` touches. The CLI backs it with the core preference store. */
export interface ProactivitySeam {
  /** The level in effect and whether someone set it on purpose (a stored preference) rather than the default. */
  current(): { level: string; explicit: boolean };
  /** Sets the global level to `contextual` unless a level is already set; returns the new preference id, or `null` when nothing was added. */
  enable(): string | null;
  /** Removes the preference `enable` added; false when it is already gone. */
  disable(id: string): boolean;
}

export interface Detection {
  present: boolean;
  /** One plain sentence: what was found, or what is missing. */
  detail: string;
}

export type ChangeAction = "create" | "update" | "run" | "unchanged";

export interface PlannedChange {
  action: ChangeAction;
  /** A path or a command line. */
  target: string;
  /** Plain-language description for `--dry-run` and the install report. */
  summary: string;
}

export interface InstallPlan {
  harness: string;
  changes: PlannedChange[];
  /** Set when installing would overwrite something omt does not own; the text says how to proceed (`--force`). */
  blocked?: string;
  /** Opaque adapter data handed back to `apply`. */
  data?: unknown;
}

/** A file omt wrote (or edited). `afterHash` lets uninstall tell "untouched since install" from "edited by the user". */
export interface FileRecord {
  path: string;
  /** What the file is for, e.g. `skill`, `mcp-config`. */
  role: string;
  existedBefore: boolean;
  beforeHash?: string;
  afterHash: string;
  /** Absolute path of the backup of the pre-install bytes (only when the file existed). */
  backup?: string;
  /** Directories omt had to create for the file, outermost first; removed on uninstall if empty. */
  createdDirs: string[];
}

export interface McpRecord {
  /** The config file holding the server entry. */
  configPath: string;
  /** Path of the entry inside that file, e.g. `["mcpServers","omt"]`. */
  keyPath: (string | number)[];
  via: "cli" | "file";
  /** Hash of the canonical JSON of the entry omt wrote. */
  valueHash: string;
  /** Backup of the config file taken before omt changed it through the CLI (only when the file existed). */
  backup?: string;
}

/** The proactive hook entry omt added to the harness settings (`--proactive`). */
export interface HookRecord {
  configPath: string;
  /** Hash of the hook group omt wrote. */
  valueHash: string;
  /** The proactivity preference omt added; absent when the user already had one. */
  preferenceId?: string;
}

export interface ManifestEntry {
  harness: string;
  installedAt: string;
  mcp?: McpRecord;
  hook?: HookRecord;
  files: FileRecord[];
}

export interface Manifest {
  version: 1;
  entries: Record<string, ManifestEntry>;
}

export interface RemoveResult {
  /** Plain-language lines about what was taken out. */
  removed: string[];
  /** Things the user should know, e.g. a file edited after install was left alone except for the omt entry. */
  warnings: string[];
}

export interface VerifyCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface VerifyResult {
  ok: boolean;
  checks: VerifyCheck[];
}

export interface PlanOptions {
  /** The manifest entry from a previous install, if any. */
  entry?: ManifestEntry | undefined;
  /** Overwrite a same-name entry omt does not own. */
  force: boolean;
  /** Also install the opt-in proactive hook (`omt install claude-code --proactive`). */
  proactive?: boolean;
  /** Manifest entries of the other harnesses (some share files, e.g. the skill under ~/.agents/skills). */
  others: ManifestEntry[];
}

/** One coding agent (Claude Code, Codex, ...). Adapters hold harness knowledge; the engine holds manifest, dry-run and idempotence. */
export interface HarnessAdapter {
  readonly id: string;
  readonly label: string;
  /** Is the harness on this machine? Must not write anything. */
  detect(ctx: HarnessContext): Promise<Detection>;
  /** What installing would change. Must not write anything. All-`unchanged` means already installed. */
  plan(ctx: HarnessContext, options: PlanOptions): Promise<InstallPlan>;
  /** Carries out a plan that was not blocked; returns what the manifest must remember. */
  apply(ctx: HarnessContext, plan: InstallPlan): Promise<ManifestEntry>;
  /** Takes out only what omt owns, using the manifest entry. */
  remove(ctx: HarnessContext, entry: ManifestEntry): Promise<RemoveResult>;
  /** Re-reads the harness config and reports whether the install is intact. */
  verify(ctx: HarnessContext, entry?: ManifestEntry): Promise<VerifyResult>;
}
