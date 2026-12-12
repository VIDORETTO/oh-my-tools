import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../src/manifest.ts";
import { nodeFs } from "../src/node-seams.ts";
import type { ExecFn, HarnessContext } from "../src/types.ts";

export interface FakeEnv {
  root: string;
  home: string;
  dataDir: string;
  calls: string[][];
  ctx: HarnessContext;
  /** Make `claude` startable (default) or absent from PATH. */
  setClaude(present: boolean): void;
  /** Make another harness binary (codex, opencode, pi, omp) answer `--version`. */
  setBinary(name: string, present: boolean): void;
  cleanup(): void;
}

export const FAKE_MCP = { command: "C:/node/node.exe", args: ["--disable-warning=ExperimentalWarning", "C:/omt/packages/cli/src/bin.ts", "mcp"] };
export const FAKE_SKILL = "---\nname: omt\ndescription: fake\n---\nbody\n";

/** A throwaway home + data dir under the OS temp dir, a scripted `claude`, and the real (injected) fs. Never the real home. */
export function fakeEnv(): FakeEnv {
  const root = mkdtempSync(join(tmpdir(), "omt-harness-"));
  const home = join(root, "home");
  const dataDir = join(root, "data");
  mkdirSync(home, { recursive: true });
  const calls: string[][] = [];
  let claudePresent = true;
  const binaries = new Set<string>();
  const claudeJson = join(home, ".claude.json");
  const readJson = (): Record<string, any> => (existsSync(claudeJson) ? JSON.parse(readFileSync(claudeJson, "utf8")) : {});
  const exec: ExecFn = async (command, args) => {
    calls.push([command, ...args]);
    if (command !== "claude" && binaries.has(command) && args[0] === "--version") return { code: 0, stdout: "1.0.0\n", stderr: "" };
    if (command !== "claude" || !claudePresent) throw Object.assign(new Error(`spawn ${command} ENOENT`), { code: "ENOENT" });
    if (args[0] === "--version") return { code: 0, stdout: "2.1.345\n", stderr: "" };
    if (args[0] === "mcp" && args[1] === "add-json") {
      const [, , , , name, json] = args;
      const doc = readJson();
      doc.mcpServers ??= {};
      if (doc.mcpServers[name!] !== undefined) return { code: 1, stdout: "", stderr: "already exists" };
      doc.mcpServers[name!] = JSON.parse(json!);
      writeFileSync(claudeJson, `${JSON.stringify(doc, null, 2)}\n`);
      return { code: 0, stdout: "added\n", stderr: "" };
    }
    if (args[0] === "mcp" && args[1] === "remove") {
      const doc = readJson();
      if (doc.mcpServers?.[args[2]!] === undefined) return { code: 1, stdout: "", stderr: "not found" };
      delete doc.mcpServers[args[2]!];
      writeFileSync(claudeJson, `${JSON.stringify(doc, null, 2)}\n`);
      return { code: 0, stdout: "removed\n", stderr: "" };
    }
    return { code: 1, stdout: "", stderr: "unknown" };
  };
  return {
    root,
    home,
    dataDir,
    calls,
    ctx: { home, dataDir, fs: nodeFs, exec, mcp: FAKE_MCP, skill: FAKE_SKILL, platform: "linux" },
    setClaude(present) {
      claudePresent = present;
    },
    setBinary(name, present) {
      if (present) binaries.add(name);
      else binaries.delete(name);
    },
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

export const snapshot = (path: string): { hash: string; mtimeMs: number } | undefined =>
  existsSync(path) ? { hash: sha256(readFileSync(path)), mtimeMs: statSync(path).mtimeMs } : undefined;

export const addCalls = (env: FakeEnv): string[][] => env.calls.filter((c) => c[1] === "mcp" && (c[2] === "add-json" || c[2] === "remove"));

export const FAKE_HOOK = { command: "C:/node/node.exe", args: ["--disable-warning=ExperimentalWarning", "C:/omt/packages/cli/src/hook.ts"] };

/** Stands in for the core preference store: `enable` adds p-001 only when no level was ever set. */
export function fakeProactivity(initial: { level: string; explicit: boolean } = { level: "on_request", explicit: false }) {
  const state = { ...initial, calls: [] as string[] };
  return {
    state,
    current: () => ({ level: state.level, explicit: state.explicit }),
    enable() {
      state.calls.push("enable");
      if (state.explicit) return null;
      state.level = "contextual";
      state.explicit = true;
      return "p-001";
    },
    disable(id: string) {
      state.calls.push(`disable:${id}`);
      state.level = "on_request";
      state.explicit = false;
      return true;
    },
  };
}
