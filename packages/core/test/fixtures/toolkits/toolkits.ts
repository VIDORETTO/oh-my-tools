/**
 * Fictional toolkits for T2 tests (AC-009, AC-010, AC-025, AC-044). Path → file text;
 * no real account, toolkit or user path (OT-007).
 */

export type FileTree = Record<string, string>;

const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\n${description}\n`;

/** AC-009: one collection per kind of child, with names no fixed list would cover whole. */
export const agentToolkit: FileTree = {
  "kits/a/AGENTS.md": "# Agent a\n\nInstructions for the support agent.\n",
  "kits/a/README.md": "# Kit a\n\nA customer support agent kit.\n",
  "skills/b/SKILL.md": skill("b", "Summarize meeting transcripts into action items."),
  "skills/b/scripts/run.py": "print('b')\n",
  "video/c/pyproject.toml": '[project]\nname = "c"\ndescription = "Cut silences from recorded videos."\n\n[project.scripts]\nc = "c.main:run"\n',
  "video/c/README.md": "# c\n\nCut silences from recorded videos.\n",
  "video/d/pyproject.toml": '[project]\nname = "d"\ndescription = "Frame utilities."\n',
  "video/d/README.md": "# d\n\nFrame utilities for video tools.\n",
  "docs/notes.md": "General notes, not a capability.\n",
};

/** AC-044: collections called `ferramentas/` and `pacotes/`, children with their own README or manifest. */
export const fictionalCollections: FileTree = {
  "ferramentas/extrator-pdf/README.md": "# extrator-pdf\n\nExtrai tabelas de arquivos PDF.\n",
  "ferramentas/extrator-pdf/main.py": "print('pdf')\n",
  "ferramentas/conversor/package.json": JSON.stringify({ name: "conversor", description: "Converte planilhas.", bin: { conversor: "bin.js" } }),
  "ferramentas/conversor/bin.js": "console.log('x');\n",
  "ferramentas/rascunho/notes.txt": "sem README\n",
  "pacotes/datas/package.json": JSON.stringify({ name: "datas", description: "Funções de datas.", exports: "./index.js" }),
  "pacotes/datas/index.js": "export {};\n",
  "pacotes/cores/README.md": "# cores\n\nPaletas de cores.\n",
  "src/index.ts": "export {};\n",
  "src/util.ts": "export {};\n",
};

/** AC-010: one directory per detector row, inside a collection so each is segmented. */
export const detectorCases: Record<string, { files: FileTree; kind: string }> = {
  "node-cli": { files: { "package.json": JSON.stringify({ name: "x", bin: "cli.js" }) }, kind: "cli" },
  "node-library": { files: { "package.json": JSON.stringify({ name: "x", exports: "./index.js" }) }, kind: "library" },
  "node-main-library": { files: { "package.json": JSON.stringify({ name: "x", main: "index.js" }) }, kind: "library" },
  "python-cli": { files: { "pyproject.toml": '[project]\nname = "x"\n\n[project.scripts]\nx = "x:main"\n' }, kind: "cli" },
  "python-library": { files: { "pyproject.toml": '[project]\nname = "x"\n' }, kind: "library" },
  skill: { files: { "SKILL.md": skill("x", "Does x.") }, kind: "skill" },
  "skill-without-frontmatter": { files: { "SKILL.md": "# x\n\nNo frontmatter.\n" }, kind: "reference" },
  "mcp-server-json": { files: { "server.json": "{}", "package.json": JSON.stringify({ name: "x", bin: "x.js" }) }, kind: "mcp-server" },
  "mcp-node-sdk": { files: { "package.json": JSON.stringify({ name: "x", bin: "x.js", dependencies: { "@modelcontextprotocol/sdk": "^1.0.0" } }) }, kind: "mcp-server" },
  "mcp-python-sdk": { files: { "pyproject.toml": '[project]\nname = "x"\ndependencies = ["mcp[cli]>=1.2"]\n' }, kind: "mcp-server" },
  "github-action": { files: { "action.yml": "name: x\nruns:\n  using: node20\n" }, kind: "github-action" },
  "github-action-yaml": { files: { "action.yaml": "name: x\n" }, kind: "github-action" },
  dockerfile: { files: { Dockerfile: "FROM alpine\n" }, kind: "docker-app" },
  compose: { files: { "compose.yaml": "services: {}\n" }, kind: "docker-app" },
  "agent-kit": { files: { "AGENTS.md": "# rules\n", "README.md": "# kit\n" }, kind: "agent-kit" },
  "agent-kit-claude": { files: { "CLAUDE.md": "# rules\n", "README.md": "# kit\n" }, kind: "agent-kit" },
  "agent-plugin": { files: { ".claude-plugin/plugin.json": "{}", "README.md": "# p\n" }, kind: "agent-plugin" },
  "rust-cli": { files: { "Cargo.toml": '[package]\nname = "x"\n', "src/main.rs": "fn main() {}\n" }, kind: "cli" },
  "rust-library": { files: { "Cargo.toml": '[package]\nname = "x"\n', "src/lib.rs": "\n" }, kind: "library" },
  "go-cli": { files: { "go.mod": "module x\n", "cmd/x/main.go": "package main\n" }, kind: "cli" },
  openapi: { files: { "openapi.yaml": "openapi: 3.1.0\n" }, kind: "api" },
  template: { files: { "cookiecutter.json": "{}" }, kind: "template" },
  task: { files: { Makefile: "all:\n", "README.md": "# t\n" }, kind: "task" },
  "docs-only": { files: { "README.md": "# Guide\n\nHow to do things.\n", "guide.md": "# more\n" }, kind: "reference" },
};
