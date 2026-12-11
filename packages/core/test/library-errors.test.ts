import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, loadGolden, OmtError, parseGolden } from "@oh-my-tools/core";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-core-liberr-"));
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true });
});

async function thrown(action: () => unknown): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
}

// Each case sets up its failure and returns the library call that must throw.
const CASES: Array<[code: string, setup: () => () => unknown]> = [
  ["catalog_missing", () => () => createCatalog({ dataDir }).find({ goal: "pdf" })],
  [
    "config_invalid",
    () => {
      writeFileSync(join(dataDir, "config.toml"), "sources = [not valid toml");
      return () => createCatalog({ dataDir }).find({ goal: "pdf" });
    },
  ],
  [
    "catalog_too_new",
    () => {
      const db = new DatabaseSync(join(dataDir, "index.db"));
      db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
      db.exec("INSERT INTO meta (key, value) VALUES ('schema_version', '999')");
      db.close();
      return () => createCatalog({ dataDir }).find({ goal: "pdf" });
    },
  ],
  [
    "golden_invalid",
    () => {
      const file = join(dataDir, "golden.toml");
      writeFileSync(file, "[[query]]\nid = ");
      return () => loadGolden(file);
    },
  ],
];

describe("AC-043: the library throws typed errors, never writes to stdout or exits", () => {
  it.each(CASES)("%s: OmtError with that code, no stdout write, no process.exit", async (code, setup) => {
    const call = setup();
    const stdout = vi.spyOn(process.stdout, "write");
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);

    const error = await thrown(call);

    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe(code);
    expect(stdout).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("golden_invalid also comes from parseGolden on malformed content", async () => {
    const error = await thrown(() => parseGolden("not = [valid"));
    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe("golden_invalid");
  });
});
