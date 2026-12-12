import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acquireSyncLock, OmtError, SYNC_LOCK_FILE } from "@oh-my-tools/core";
import { createBackgroundSync } from "../src/index.ts";

let dataDir: string;
beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-bgsync-"));
});
afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

const now = new Date("2026-12-10T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

function setup(run: () => Promise<unknown>) {
  const errors: string[] = [];
  const sync = createBackgroundSync({ dataDir, run, clock: () => now, onError: (message) => errors.push(message) });
  return { sync, errors };
}

describe("background sync", () => {
  it("starts without waiting and says `already running` for a second request while it runs", async () => {
    let finish!: () => void;
    let calls = 0;
    const { sync } = setup(() => ((calls += 1), new Promise<void>((resolve) => (finish = resolve))));
    expect(sync.start("requested")).toBe("started");
    expect(sync.start("requested")).toBe("already running");
    await flush();
    finish();
    await flush();
    expect(sync.start("requested")).toBe("started");
    await flush();
    expect(calls).toBe(2);
  });

  it("a lock held by a live process means `already running`, and nothing is started", () => {
    let calls = 0;
    const { sync } = setup(async () => void (calls += 1));
    const lock = acquireSyncLock(join(dataDir, SYNC_LOCK_FILE), { now: () => now });
    expect(sync.start("requested")).toBe("already running");
    lock.release();
    expect(calls).toBe(0);
  });

  it("lazy: only a last sync older than 24 h starts; never synced or recent does not", () => {
    let calls = 0;
    const { sync } = setup(async () => void (calls += 1));
    expect(sync.startIfStale(null)).toBe("fresh");
    expect(sync.startIfStale(hoursAgo(23))).toBe("fresh");
    expect(calls).toBe(0);
    expect(sync.startIfStale(hoursAgo(25))).toBe("started");
  });

  it("a failure goes to onError and to one audit line, and a sync_in_progress race is silent", async () => {
    const failing = setup(async () => {
      throw new Error("boom");
    });
    failing.sync.start("lazy");
    await flush();
    expect(failing.errors.join()).toContain("boom");
    expect(readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8")).toContain("sync.failed");

    const raced = setup(async () => {
      throw new OmtError("sync_in_progress", "busy");
    });
    raced.sync.start("lazy");
    await flush();
    expect(raced.errors).toEqual([]);
  });
});
