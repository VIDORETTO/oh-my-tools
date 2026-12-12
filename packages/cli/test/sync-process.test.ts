import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireSyncLock, LOCK_STALE_MS, SYNC_LOCK_FILE } from "@oh-my-tools/core";
import { run, type CliIo } from "../src/run.ts";

// Real Node processes (OT-002): sequential calls in one process do not prove AC-029/AC-030.
vi.setConfig({ testTimeout: 180_000 });

const RUN_TS = pathToFileURL(join(import.meta.dirname, "../src/run.ts")).href;
const FAKE_TS = pathToFileURL(join(import.meta.dirname, "../../source-github/test/fake-github.ts")).href;

/**
 * One `omt sync --json` in its own process, over a fake GitHub with 60 own
 * repositories and 60 stars (2 + 2 L1 pages). Each L1 page request waits
 * OMT_TEST_PAGE_DELAY_MS and is announced on stderr as `page <n> start`.
 */
const CHILD = `
import { run } from ${JSON.stringify(RUN_TS)};
import { FakeGitHub } from ${JSON.stringify(FAKE_TS)};
const fake = new FakeGitHub("ana");
for (let i = 0; i < 60; i++) fake.addRepo("ana/tool-" + i, { description: "Own tool with the word marker" + i + "." });
for (let i = 0; i < 60; i++) fake.star("dev" + i + "/lib-" + i, { description: "Starred library number " + i + "." });
const delay = Number(process.env.OMT_TEST_PAGE_DELAY_MS ?? "0");
let page = 0;
const fetch = async (input, init) => {
  if (init?.method === "POST" && /query\\s+Reconcile/.test(String(init.body))) {
    page++;
    process.stderr.write("page " + page + " start\\n");
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return fake.fetch(input, init);
};
const exec = async () => ({ stdout: "gho_test_token\\n" });
const keyring = { set() {}, delete() { return false; }, list() { return []; } };
process.exitCode = await run(["sync", "--json"], process, { env: process.env, github: { exec, keyring, fetch } });
`;

interface Child {
  process: ChildProcess;
  stdout: () => string;
  stderr: () => string;
  exit: Promise<number | null>;
  /** Resolves when stderr shows `text`. */
  waitFor: (text: string) => Promise<void>;
}

const children: ChildProcess[] = [];

function startSync(dataDir: string, pageDelayMs = 0): Child {
  const child = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", CHILD], {
    env: { ...process.env, OMT_DATA_DIR: dataDir, OMT_TEST_PAGE_DELAY_MS: String(pageDelayMs) },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  children.push(child);
  let out = "";
  let err = "";
  const watchers: { text: string; resolve: () => void }[] = [];
  child.stdout!.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
  child.stderr!.on("data", (chunk: Buffer) => {
    err += chunk.toString("utf8");
    for (const w of watchers.splice(0)) (err.includes(w.text) ? w.resolve : () => watchers.push(w))();
  });
  const exit = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
  return {
    process: child,
    stdout: () => out,
    stderr: () => err,
    exit,
    waitFor: (text) =>
      new Promise<void>((resolve, reject) => {
        if (err.includes(text)) return resolve();
        watchers.push({ text, resolve });
        void exit.then((code) => reject(new Error(`sync exited (${String(code)}) before "${text}"; stderr:\n${err}`)));
      }),
  };
}

function query<T>(dataDir: string, sql: string): T {
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    return db.prepare(sql).get() as T;
  } finally {
    db.close();
  }
}

function snapshot(dataDir: string) {
  return {
    integrity: query<{ integrity_check: string }>(dataDir, "PRAGMA integrity_check").integrity_check,
    active: query<{ n: number }>(dataDir, "SELECT COUNT(*) AS n FROM repositories WHERE status = 'active'").n,
    gone: query<{ n: number }>(dataDir, "SELECT COUNT(*) AS n FROM repositories WHERE status = 'gone'").n,
    owned: query<{ n: number }>(dataDir, "SELECT COUNT(*) AS n FROM repositories WHERE is_owned = 1").n,
    starred: query<{ n: number }>(dataDir, "SELECT COUNT(*) AS n FROM repositories WHERE is_starred = 1").n,
    capabilities: query<{ n: number }>(dataDir, "SELECT COUNT(*) AS n FROM capabilities").n,
    /** Repositories whose metadata was written without their T1 card: must be none. */
    withoutCard: query<{ n: number }>(
      dataDir,
      "SELECT COUNT(*) AS n FROM repositories r WHERE NOT EXISTS (SELECT 1 FROM capabilities c WHERE c.repo_node_id = r.node_id AND c.path = '')",
    ).n,
  };
}

async function omt(dataDir: string, ...argv: string[]) {
  let out = "";
  let err = "";
  const io: CliIo = {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
  };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out, err };
}

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "omt-proc-"));
  dirs.push(dir);
  return dir;
}

let dataDir: string;
beforeEach(() => {
  dataDir = tempDir();
});
afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGKILL");
    await exited;
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("sync across real processes (FR-012)", () => {
  it("AC-029: a second sync while one runs exits non-zero with 'sync in progress'; reads keep working; the catalog stays intact", async () => {
    const first = startSync(dataDir, 1500);
    await first.waitFor("page 3 start"); // own repositories written, stars in flight

    const second = startSync(dataDir);
    const secondCode = await second.exit;

    expect(secondCode).not.toBe(0);
    expect(JSON.parse(second.stdout())).toMatchObject({ error: { code: "sync_in_progress" } });
    expect(second.stdout()).toMatch(/sync is already in progress/i);
    expect(second.stderr()).not.toContain("page 1 start"); // it never reached GitHub

    // A read while the first sync still writes (WAL snapshot).
    const found = await omt(dataDir, "find", "marker7", "--json");
    expect(found.code).toBe(0);
    expect((JSON.parse(found.out) as { items: { id: string }[] }).items.map((item) => item.id)).toEqual(["gh:ana/tool-7#"]);
    expect(first.process.exitCode).toBeNull(); // the first sync was still running during the read

    expect(await first.exit).toBe(0);
    expect(JSON.parse(first.stdout())).toMatchObject({ complete: true, mode: "full" });
    expect(existsSync(join(dataDir, SYNC_LOCK_FILE))).toBe(false);
    expect(snapshot(dataDir)).toMatchObject({ integrity: "ok", active: 120, withoutCard: 0 });
  });

  it("AC-030: a sync killed in the middle of a page leaves a consistent catalog; the next run finishes with the same counts as an uninterrupted sync", async () => {
    const reference = tempDir();
    const uninterrupted = startSync(reference);
    expect(await uninterrupted.exit).toBe(0);
    const expected = snapshot(reference);
    expect(expected).toMatchObject({ integrity: "ok", active: 120, owned: 60, starred: 60, gone: 0, withoutCard: 0 });

    const killed = startSync(dataDir, 5000);
    await killed.waitFor("page 3 start"); // the 3rd L1 page is in flight
    killed.process.kill("SIGKILL"); // TerminateProcess on Windows (taskkill /F)
    await killed.exit;

    // The killed process left its lock behind; it is stale (PID gone) and must not block the next run.
    expect(existsSync(join(dataDir, SYNC_LOCK_FILE))).toBe(true);
    const between = snapshot(dataDir);
    expect(between).toMatchObject({ integrity: "ok", withoutCard: 0 });
    expect(between.active).toBe(60);
    const status = await omt(dataDir, "status", "--json");
    expect(JSON.parse(status.out).pending).toContain("resume full reconciliation of starred repositories");

    const next = startSync(dataDir);
    expect(await next.exit).toBe(0);
    expect(JSON.parse(next.stdout())).toMatchObject({ complete: true, mode: "full", pending: [] });
    expect(snapshot(dataDir)).toEqual(expected);
    expect(existsSync(join(dataDir, SYNC_LOCK_FILE))).toBe(false);
  });
});

describe("sync.lock", () => {
  it("a lock held by a live process refuses a second holder; release frees it", () => {
    const file = join(dataDir, SYNC_LOCK_FILE);
    const lock = acquireSyncLock(file);
    expect(() => acquireSyncLock(file)).toThrow(expect.objectContaining({ code: "sync_in_progress" }));
    lock.release();
    expect(existsSync(file)).toBe(false);
    acquireSyncLock(file).release();
  });

  it("a lock whose PID no longer exists, or older than 30 min, is stale and replaced (never an orphan for good)", () => {
    const file = join(dataDir, SYNC_LOCK_FILE);
    writeFileSync(file, JSON.stringify({ pid: 4242, startedAt: new Date().toISOString() }));
    acquireSyncLock(file, { isAlive: () => false }).release();

    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    writeFileSync(file, JSON.stringify({ pid: process.pid, startedAt: new Date(now - LOCK_STALE_MS - 1000).toISOString() }));
    acquireSyncLock(file, { now: () => new Date(now) }).release();

    writeFileSync(file, JSON.stringify({ pid: process.pid, startedAt: new Date(now - 60_000).toISOString() }));
    expect(() => acquireSyncLock(file, { now: () => new Date(now) })).toThrow(expect.objectContaining({ code: "sync_in_progress" }));
  });

  it("an unreadable lock (process died before writing it) is stale after a few seconds", () => {
    const file = join(dataDir, SYNC_LOCK_FILE);
    writeFileSync(file, "");
    expect(() => acquireSyncLock(file)).toThrow(expect.objectContaining({ code: "sync_in_progress" }));
    const old = new Date(Date.now() - 60_000);
    utimesSync(file, old, old);
    acquireSyncLock(file).release();
  });
});
