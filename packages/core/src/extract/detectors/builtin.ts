import { parse as parseToml } from "smol-toml";
import type { Detection, Detector, DetectorContext } from "./types.ts";

/** Built-in detectors of MASTER §12.2; the order of the table is the priority order. */

export function fileOf(context: DetectorContext, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [path, text] of context.files) if (path.toLowerCase() === lower) return text;
  return undefined;
}

function hasPath(context: DetectorContext, test: (path: string) => boolean): boolean {
  return context.paths.some((path) => test(path.toLowerCase()));
}

function topLevel(context: DetectorContext, ...names: string[]): string | undefined {
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  return context.paths.find((path) => wanted.has(path.toLowerCase()));
}

type Json = Record<string, unknown>;

export function packageJson(context: DetectorContext): Json | null {
  const text = fileOf(context, "package.json");
  if (text === undefined) return null;
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;
  } catch {
    return null;
  }
}

function toml(context: DetectorContext, name: string): Json | null {
  const text = fileOf(context, name);
  if (text === undefined) return null;
  try {
    return parseToml(text) as Json;
  } catch {
    return null;
  }
}

export function pyproject(context: DetectorContext): Json | null {
  return toml(context, "pyproject.toml");
}

function table(value: unknown, ...keys: string[]): Json | null {
  let current: unknown = value;
  for (const key of keys) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) return null;
    current = (current as Json)[key];
  }
  return typeof current === "object" && current !== null && !Array.isArray(current) ? (current as Json) : null;
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object" && value !== null) return Object.keys(value).length > 0;
  return false;
}

function nodeDependencies(pkg: Json): string[] {
  return ["dependencies", "devDependencies", "peerDependencies"].flatMap((key) => Object.keys(table(pkg, key) ?? {}));
}

function pythonDependencies(project: Json): string[] {
  const deps = table(project, "project")?.["dependencies"];
  const list = Array.isArray(deps) ? deps.filter((dep): dep is string => typeof dep === "string") : [];
  const poetry = Object.keys(table(project, "tool", "poetry", "dependencies") ?? {});
  // `mcp[cli]>=1.2` → `mcp`.
  return [...list.map((dep) => dep.trim().split(/[\s<>=!~;[(]/)[0]!.toLowerCase()), ...poetry.map((dep) => dep.toLowerCase())];
}

/** Frontmatter: the file starts with a `---` line and a later `---` line closes it. */
export function frontmatter(text: string): Record<string, string> | null {
  const match = /^\u{FEFF}?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/u.exec(text);
  if (!match) return null;
  const fields: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const field = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (field) fields[field[1]!.toLowerCase()] = field[2]!.trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return fields;
}

const MCP_NODE_SDK = "@modelcontextprotocol/sdk";
const MCP_PYTHON_SDKS = new Set(["mcp", "fastmcp"]);

function found(kind: Detection["kind"], ...signals: string[]): Detection {
  return { kind, signals };
}

export const skillDetector: Detector = {
  id: "skill",
  priority: 100,
  reads: ["SKILL.md"],
  detect(context) {
    const text = fileOf(context, "SKILL.md");
    return text !== undefined && frontmatter(text) !== null ? found("skill", "SKILL.md#frontmatter") : null;
  },
};

export const mcpServerDetector: Detector = {
  id: "mcp-server",
  priority: 95,
  reads: ["server.json", "package.json", "pyproject.toml"],
  detect(context) {
    if (topLevel(context, "server.json")) return found("mcp-server", "server.json");
    const pkg = packageJson(context);
    if (pkg && nodeDependencies(pkg).includes(MCP_NODE_SDK)) return found("mcp-server", "package.json#mcp-sdk");
    const py = pyproject(context);
    if (py && pythonDependencies(py).some((dep) => MCP_PYTHON_SDKS.has(dep))) return found("mcp-server", "pyproject.toml#mcp-sdk");
    return null;
  },
};

export const agentPluginDetector: Detector = {
  id: "agent-plugin",
  priority: 90,
  reads: [],
  detect(context) {
    const manifest = topLevel(context, ".claude-plugin/plugin.json", "gemini-extension.json");
    return manifest ? found("agent-plugin", manifest) : null;
  },
};

export const githubActionDetector: Detector = {
  id: "github-action",
  priority: 85,
  reads: [],
  detect(context) {
    const manifest = topLevel(context, "action.yml", "action.yaml");
    return manifest ? found("github-action", manifest) : null;
  },
};

export const cliDetector: Detector = {
  id: "cli",
  priority: 80,
  reads: ["package.json", "pyproject.toml", "Cargo.toml"],
  detect(context) {
    const pkg = packageJson(context);
    if (pkg && nonEmpty(pkg["bin"])) return found("cli", "package.json#bin");
    const py = pyproject(context);
    if (py && (nonEmpty(table(py, "project", "scripts")) || nonEmpty(table(py, "tool", "poetry", "scripts")))) return found("cli", "pyproject.toml#scripts");
    const cargo = toml(context, "Cargo.toml");
    if (cargo && nonEmpty(cargo["bin"])) return found("cli", "Cargo.toml#bin");
    if (cargo && topLevel(context, "src/main.rs")) return found("cli", "src/main.rs");
    if (topLevel(context, "go.mod") && (topLevel(context, "main.go") || hasPath(context, (path) => path.startsWith("cmd/") && path.endsWith(".go")))) {
      return found("cli", "go.mod#main");
    }
    return null;
  },
};

export const libraryDetector: Detector = {
  id: "library",
  priority: 70,
  reads: ["package.json", "pyproject.toml", "Cargo.toml"],
  detect(context) {
    const pkg = packageJson(context);
    if (pkg && (nonEmpty(pkg["exports"]) || nonEmpty(pkg["main"]))) return found("library", "package.json#exports");
    const py = pyproject(context);
    if (py && table(py, "project")) return found("library", "pyproject.toml#project");
    if (topLevel(context, "Cargo.toml") && topLevel(context, "src/lib.rs")) return found("library", "src/lib.rs");
    if (topLevel(context, "go.mod")) return found("library", "go.mod");
    return null;
  },
};

export const dockerDetector: Detector = {
  id: "docker-app",
  priority: 60,
  reads: [],
  detect(context) {
    const file = topLevel(context, "Dockerfile", "compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml");
    return file ? found("docker-app", file) : null;
  },
};

export const openApiDetector: Detector = {
  id: "api",
  priority: 55,
  reads: [],
  detect(context) {
    const file = topLevel(context, "openapi.yaml", "openapi.yml", "openapi.json");
    return file ? found("api", file) : null;
  },
};

export const templateDetector: Detector = {
  id: "template",
  priority: 50,
  reads: [],
  detect(context) {
    const file = topLevel(context, "cookiecutter.json", "copier.yml", "copier.yaml");
    return file ? found("template", file) : null;
  },
};

/** Nested SKILL.md files that make a folder a kit even without AGENTS.md/CLAUDE.md. */
const MIN_BUNDLED_SKILLS = 2;

export const agentKitDetector: Detector = {
  id: "agent-kit",
  priority: 40,
  reads: [],
  detect(context) {
    const instructions = topLevel(context, "AGENTS.md", "CLAUDE.md");
    const readme = context.paths.some((path) => !path.includes("/") && /^readme(\.[a-z]+)?$/i.test(path));
    if (instructions && readme) return found("agent-kit", instructions, "README");
    // A kit that bundles skills but has no instructions file of its own (S2: the author's spec kit).
    const nestedSkills = context.paths.filter((path) => path.includes("/") && /(^|\/)skill\.md$/i.test(path)).length;
    return readme && nestedSkills >= MIN_BUNDLED_SKILLS ? found("agent-kit", "nested-skills", "README") : null;
  },
};

export const taskDetector: Detector = {
  id: "task",
  priority: 30,
  reads: [],
  detect(context) {
    const file = topLevel(context, "Makefile", "justfile");
    return file ? found("task", file) : null;
  },
};

const DOC_FILE = /\.(md|markdown|mdx|txt|rst|adoc|png|jpe?g|gif|svg|webp)$/i;

/** Fallback: documentation only, or nothing a detector recognizes. */
export const referenceDetector: Detector = {
  id: "reference",
  priority: 0,
  reads: [],
  detect(context) {
    return found("reference", context.paths.every((path) => DOC_FILE.test(path)) ? "docs-only" : "no-manifest");
  },
};

export const BUILTIN_DETECTORS: readonly Detector[] = [
  skillDetector,
  mcpServerDetector,
  agentPluginDetector,
  githubActionDetector,
  cliDetector,
  libraryDetector,
  dockerDetector,
  openApiDetector,
  templateDetector,
  agentKitDetector,
  taskDetector,
  referenceDetector,
];
