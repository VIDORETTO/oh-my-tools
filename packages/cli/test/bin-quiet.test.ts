import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const BIN = join(import.meta.dirname, "../src/bin.ts");
const dataDir = mkdtempSync(join(tmpdir(), "omt-bin-"));
afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

const omt = (...args: string[]) =>
  spawnSync(process.execPath, [BIN, ...args], { encoding: "utf8", env: { ...process.env, OMT_DATA_DIR: dataDir } });

describe("omt bin (FD-003)", () => {
  it("prints its version", () => {
    const r = omt("--version");
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("does not print Node's SQLite ExperimentalWarning, even when it opens the catalog", () => {
    const r = omt("status", "--json");
    expect(r.status).toBe(0);
    expect(r.stderr).not.toMatch(/ExperimentalWarning|SQLite/);
    expect(r.stderr.trim()).toBe("");
  });
});
