import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run, type CliIo } from "../src/run.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function captureIo(): CliIo & { out: () => string; err: () => string } {
  let out = "";
  let err = "";
  return {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
    out: () => out,
    err: () => err,
  };
}

describe("AC-043 (CLI): omt find without a catalog", () => {
  it("--json prints a typed error on stdout, exits non-zero and creates no index.db", async () => {
    const io = captureIo();

    const code = await run(["find", "x", "--json"], io, { env: { OMT_DATA_DIR: dataDir } });

    expect(code).not.toBe(0);
    const parsed = JSON.parse(io.out()) as { error: { code: string; message: string } };
    expect(parsed.error.code).toBe("catalog_missing");
    expect(parsed.error.message).toContain("omt init");
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("text mode explains on stderr and keeps stdout empty", async () => {
    const io = captureIo();

    const code = await run(["find", "x"], io, { env: { OMT_DATA_DIR: dataDir } });

    expect(code).not.toBe(0);
    expect(io.out()).toBe("");
    expect(io.err()).toContain("omt init");
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("an unknown command is a usage error with exit code 2", async () => {
    const io = captureIo();
    const code = await run(["nope"], io, { env: { OMT_DATA_DIR: dataDir } });
    expect(code).toBe(2);
  });
});
