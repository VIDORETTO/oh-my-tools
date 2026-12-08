import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, KNOWN_SCHEMA_VERSION, OmtError, resolveDataDir, Store } from "@oh-my-tools/core";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-core-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true });
});

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
}

describe("AC-043: library errors are typed and silent", () => {
  it("throws catalog_missing for an empty data dir, without stdout, exit or creating index.db", async () => {
    vi.stubEnv("OMT_DATA_DIR", dataDir);
    const stdout = vi.spyOn(process.stdout, "write");
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);

    const error = await captureError(createCatalog().find({ goal: "x" }));

    expect(error).toBeInstanceOf(OmtError);
    expect(error).toBeInstanceOf(Error);
    expect((error as OmtError).code).toBe("catalog_missing");
    expect((error as OmtError).message).toContain("omt init");
    expect(stdout).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("uses an explicit dataDir option over the environment", async () => {
    vi.stubEnv("OMT_DATA_DIR", join(dataDir, "elsewhere"));
    const error = await captureError(createCatalog({ dataDir }).find({ goal: "x" }));
    expect((error as OmtError).code).toBe("catalog_missing");
    expect((error as OmtError).message).toContain(dataDir);
  });

  it("OT-010: throws catalog_too_new when index.db has a newer schema_version", async () => {
    const db = new DatabaseSync(join(dataDir, "index.db"));
    db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    db.exec("INSERT INTO meta (key, value) VALUES ('schema_version', '99')");
    db.close();

    const error = await captureError(createCatalog({ dataDir }).find({ goal: "x" }));

    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe("catalog_too_new");
  });

  it("show without a catalog throws catalog_missing as a typed error; status still answers", async () => {
    const catalog = createCatalog({ dataDir });
    const error = await captureError(catalog.show("gh:a/b#"));
    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe("catalog_missing");
    await expect(catalog.status()).resolves.toMatchObject({ lastSync: null });
  });

  it("sync without a configured source throws source_missing as a typed error", async () => {
    const error = await captureError(createCatalog({ dataDir }).sync());
    expect(error).toBeInstanceOf(OmtError);
    expect((error as OmtError).code).toBe("source_missing");
  });
});

describe("Store migrations", () => {
  it("creates index.db at the latest schema_version and records migration 001 first", () => {
    const store = Store.open(join(dataDir, "index.db"), { create: true });
    expect(store.schemaVersion()).toBe(KNOWN_SCHEMA_VERSION);
    store.close();

    const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
    const meta = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get();
    const applied = db.prepare("SELECT name FROM schema_migrations ORDER BY name").all();
    const journal = db.prepare("PRAGMA journal_mode").get();
    db.close();
    expect(meta).toEqual({ value: String(KNOWN_SCHEMA_VERSION) });
    expect(applied[0]).toEqual({ name: "001_init.sql" });
    expect(applied).toHaveLength(KNOWN_SCHEMA_VERSION);
    expect(journal).toEqual({ journal_mode: "wal" });
  });

  it("is idempotent when opened again", () => {
    Store.open(join(dataDir, "index.db"), { create: true }).close();
    const store = Store.open(join(dataDir, "index.db"), { create: true });
    expect(store.schemaVersion()).toBe(KNOWN_SCHEMA_VERSION);
    store.close();
  });

  it("a catalog that exists with a known schema passes the check and reaches the search", async () => {
    Store.open(join(dataDir, "index.db"), { create: true }).close();
    await expect(createCatalog({ dataDir }).find({ goal: "x" })).resolves.toEqual({ mode: "lexical", items: [] });
  });
});

describe("resolveDataDir (FR-026)", () => {
  it("OMT_DATA_DIR overrides every platform default", () => {
    expect(resolveDataDir({ env: { OMT_DATA_DIR: "/custom/omt" }, platform: "linux", home: "/home/u" })).toBe("/custom/omt");
  });

  it("Windows uses %APPDATA%\\oh-my-tools", () => {
    expect(
      resolveDataDir({ env: { APPDATA: "C:\\Users\\u\\AppData\\Roaming" }, platform: "win32", home: "C:\\Users\\u" }),
    ).toBe("C:\\Users\\u\\AppData\\Roaming\\oh-my-tools");
  });

  it("macOS uses ~/Library/Application Support/oh-my-tools", () => {
    expect(resolveDataDir({ env: {}, platform: "darwin", home: "/Users/u" })).toBe(
      "/Users/u/Library/Application Support/oh-my-tools",
    );
  });

  it("Linux uses $XDG_DATA_HOME, falling back to ~/.local/share", () => {
    expect(resolveDataDir({ env: { XDG_DATA_HOME: "/xdg" }, platform: "linux", home: "/home/u" })).toBe("/xdg/oh-my-tools");
    expect(resolveDataDir({ env: {}, platform: "linux", home: "/home/u" })).toBe("/home/u/.local/share/oh-my-tools");
  });

  it("does not touch the file system", () => {
    const target = join(dataDir, "never-created");
    resolveDataDir({ env: { OMT_DATA_DIR: target } });
    expect(existsSync(target)).toBe(false);
  });
});
