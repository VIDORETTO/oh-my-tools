import { existsSync, readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { OmtError } from "../errors.ts";

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);
const MIGRATION_FILE = /^(\d{3})_[a-z0-9_]+\.sql$/;

interface Migration {
  version: number;
  name: string;
  sql: string;
}

function loadMigrations(): Migration[] {
  return readdirSync(MIGRATIONS_DIR)
    .map((name) => ({ name, match: MIGRATION_FILE.exec(name) }))
    .filter((entry): entry is { name: string; match: RegExpExecArray } => entry.match !== null)
    .map(({ name, match }) => ({
      version: Number(match[1]),
      name,
      sql: readFileSync(new URL(name, MIGRATIONS_DIR), "utf8"),
    }))
    .sort((a, b) => a.version - b.version);
}

const MIGRATIONS = loadMigrations();

/** Highest schema version this build knows how to read. */
export const KNOWN_SCHEMA_VERSION = MIGRATIONS.at(-1)?.version ?? 0;

export interface StoreOpenOptions {
  /** Create the file when it does not exist. Read paths must pass `false`. */
  create?: boolean;
}

/** SQLite catalog file (`index.db`) in WAL mode, migrated forward on open. */
export class Store {
  readonly db: DatabaseSync;

  private constructor(db: DatabaseSync) {
    this.db = db;
  }

  static open(file: string, options: StoreOpenOptions = {}): Store {
    if (!options.create && !existsSync(file)) {
      throw new OmtError("catalog_missing", `No catalog found at ${file}. Run \`omt init\` and then \`omt sync\` to build it.`, {
        hint: "omt init",
      });
    }
    const db = new DatabaseSync(file);
    try {
      db.exec("PRAGMA busy_timeout = 5000");
      const current = readSchemaVersion(db);
      if (current > KNOWN_SCHEMA_VERSION) {
        throw new OmtError(
          "catalog_too_new",
          `The catalog at ${file} uses schema version ${current}, but this omt only knows up to ${KNOWN_SCHEMA_VERSION}. Update omt or rebuild the catalog.`,
          { hint: "update omt" },
        );
      }
      db.exec("PRAGMA journal_mode = WAL");
      db.exec("PRAGMA foreign_keys = ON");
      migrate(db, current);
    } catch (error) {
      db.close();
      throw error;
    }
    return new Store(db);
  }

  schemaVersion(): number {
    return readSchemaVersion(this.db);
  }

  /** Runs `fn` inside `BEGIN IMMEDIATE … COMMIT`, rolling back on error. */
  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}

function readSchemaVersion(db: DatabaseSync): number {
  const hasMeta = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  if (!hasMeta) return 0;
  const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined;
  return row ? Number(row.value) : 0;
}

function migrate(db: DatabaseSync, current: number): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT");
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)").run(migration.name, new Date().toISOString());
      db.prepare(
        "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      ).run(String(migration.version));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
