import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireSyncLock, SYNC_LOCK_FILE } from "@oh-my-tools/core";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

// Real Node processes (OT-002): the handshake must not wait for the lazy sync (AC-016).
vi.setConfig({ testTimeout: 90_000 });

const RUN_TS = pathToFileURL(join(import.meta.dirname, "../src/run.ts")).href;
const FAKE_TS = pathToFileURL(join(import.meta.dirname, "../../source-github/test/fake-github.ts")).href;
const PAGE_DELAY_MS = 2500;

/** `omt mcp` over a slow fake GitHub (3 own repositories); each L1 page waits and is announced on stderr. */
const CHILD = `
import { run } from ${JSON.stringify(RUN_TS)};
import { FakeGitHub } from ${JSON.stringify(FAKE_TS)};
const fake = new FakeGitHub("ana");
for (let i = 0; i < 3; i++) fake.addRepo("ana/tool-" + i, { description: "Own tool " + i + "." });
const fetch = async (input, init) => {
  if (init?.method === "POST" && /query\\s+Reconcile/.test(String(init.body))) {
    process.stderr.write("page start\\n");
    await new Promise((resolve) => setTimeout(resolve, ${PAGE_DELAY_MS}));
  }
  return fake.fetch(input, init);
};
const exec = async () => ({ stdout: "gho_test_token\\n" });
const keyring = { set() {}, delete() { return false; }, list() { return []; } };
process.exitCode = await run(["mcp"], process, { env: process.env, github: { exec, keyring, fetch } });
`;

const dirs: string[] = [];
const children: ChildProcess[] = [];
let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-mcp-lazy-"));
  dirs.push(dataDir);
  loadFictionalCatalog(join(dataDir, "index.db"));
});
afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGKILL");
      await exited;
    }
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function setLastSync(iso: string): void {
  const db = new DatabaseSync(join(dataDir, "index.db"));
  try {
    db.prepare("INSERT INTO sync_state (source_id, last_run) VALUES ('github', ?)").run(iso);
  } finally {
    db.close();
  }
}

function audit(): { action: string; summary: string; details?: Record<string, unknown> }[] {
  const file = join(dataDir, "logs", "audit.jsonl");
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
}
const syncLines = () => audit().filter((entry) => entry.action === "sync");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(condition: () => boolean, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("timed out waiting for a condition");
    await sleep(50);
  }
}

/** Starts `omt mcp` and sends a 2025 `initialize`; resolves with the time the answer took and what the child wrote. */
async function startServer() {
  const child = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", CHILD], { env: { ...process.env, OMT_DATA_DIR: dataDir }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  children.push(child);
  let out = "";
  let err = "";
  child.stdout!.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
  child.stderr!.on("data", (chunk: Buffer) => (err += chunk.toString("utf8")));
  const started = Date.now();
  child.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "raw", version: "0" } } })}\n`);
  await until(() => out.includes('"id":1'));
  return { child, answeredAfterMs: Date.now() - started, stdout: () => out, stderr: () => err };
}

describe("omt mcp lazy sync (FR-014)", () => {
  it("AC-016: a stale catalog syncs in the background; the handshake answers first; one audit line", async () => {
    setLastSync("2020-01-01T00:00:00.000Z");
    const server = await startServer();
    expect(syncLines()).toEqual([]); // the handshake came back before the sync finished
    await until(() => syncLines().length > 0);
    expect(server.stderr()).toContain("page start");
    expect(syncLines()).toHaveLength(1);
    // stdout stayed protocol only.
    for (const line of server.stdout().split("\n").filter(Boolean)) expect(JSON.parse(line).jsonrpc).toBe("2.0");
  });

  it("AC-016: a recent sync triggers nothing", async () => {
    setLastSync(new Date().toISOString());
    const server = await startServer();
    await sleep(1500);
    expect(server.stderr()).not.toContain("page start");
    expect(syncLines()).toEqual([]);
  });

  it("AC-016: a busy lock is not duplicated", async () => {
    setLastSync("2020-01-01T00:00:00.000Z");
    const lock = acquireSyncLock(join(dataDir, SYNC_LOCK_FILE));
    try {
      const server = await startServer();
      await sleep(1500);
      expect(server.stderr()).not.toContain("page start");
      expect(syncLines()).toEqual([]);
    } finally {
      lock.release();
    }
  });

  it("a failing lazy sync is told on stderr and in the audit, never on stdout", async () => {
    setLastSync("2020-01-01T00:00:00.000Z");
    const failing = CHILD.replace('const exec = async () => ({ stdout: "gho_test_token\\n" });', "const exec = async () => { throw new Error('no gh'); };");
    expect(failing).not.toBe(CHILD);
    const child = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", failing], { env: { ...process.env, OMT_DATA_DIR: dataDir, GH_TOKEN: "", GITHUB_TOKEN: "" }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    children.push(child);
    let out = "";
    let err = "";
    child.stdout!.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
    child.stderr!.on("data", (chunk: Buffer) => (err += chunk.toString("utf8")));
    child.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "raw", version: "0" } } })}\n`);
    await until(() => audit().some((entry) => entry.action === "sync.failed"));
    expect(audit().find((entry) => entry.action === "sync.failed")!.details).toMatchObject({ reason: "lazy" });
    expect(syncLines()).toEqual([]);
    expect(err).toMatch(/background sync failed/);
    for (const line of out.split("\n").filter(Boolean)) expect(JSON.parse(line).jsonrpc).toBe("2.0");
  });
});
