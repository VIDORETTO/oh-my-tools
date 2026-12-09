/**
 * Detector interface (FR-015, MASTER §12.2): a deterministic rule that looks at one
 * capability directory and says which kind of capability it is. New detectors are
 * added to a registry; none of them knows directory names of a particular toolkit.
 */

export type CapabilityKind =
  | "skill"
  | "mcp-server"
  | "agent-plugin"
  | "github-action"
  | "cli"
  | "library"
  | "docker-app"
  | "api"
  | "template"
  | "agent-kit"
  | "task"
  | "reference";

/** What a detector sees: the directory's own files (already read) and the shape of its subtree. */
export interface DetectorContext {
  /** Text of the files read at the top of the directory (or a fixed nested path such as `.claude-plugin/plugin.json`), keyed by path relative to the directory. Binary files are absent. */
  files: ReadonlyMap<string, string>;
  /** Every blob path under the directory, relative to it. */
  paths: readonly string[];
}

export interface Detection {
  kind: CapabilityKind;
  /** Short machine-readable reasons, e.g. `package.json#bin`. */
  signals: string[];
}

export interface Detector {
  /** Stable id, used in tests and in the card's signals. */
  readonly id: string;
  /** Higher wins when several detectors match the same directory. */
  readonly priority: number;
  /** Files (relative to the directory) this detector wants read; matched case-insensitively against the tree. */
  readonly reads: readonly string[];
  detect(context: DetectorContext): Detection | null;
}
