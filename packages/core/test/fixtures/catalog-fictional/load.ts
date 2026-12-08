import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Store } from "../../../src/store/store.ts";

interface FixtureRepo {
  nodeId: string;
  fullName: string;
  origin: string;
  status: string;
}

interface FixtureCapability {
  repo: string;
  path: string;
  kind: string;
  name: string;
  origin: string;
  flags: string[];
  card: Record<string, unknown>;
}

const FIXTURE = join(import.meta.dirname, "catalog.json");

/** Writes the fictional catalog into `indexFile` (created at the current schema), as a sync would. */
export function loadFictionalCatalog(indexFile: string): void {
  const data = JSON.parse(readFileSync(FIXTURE, "utf8")) as { repositories: FixtureRepo[]; capabilities: FixtureCapability[] };
  mkdirSync(dirname(indexFile), { recursive: true });
  const store = Store.open(indexFile, { create: true });
  const now = "2026-12-07T00:00:00.000Z";
  try {
    store.transaction(() => {
      const insertRepo = store.db.prepare(
        `INSERT INTO repositories (node_id, source_id, full_name, owner, origin, is_owned, is_starred, is_private, flags, metadata, status, first_seen, last_seen)
         VALUES (?, 'github', ?, ?, ?, ?, ?, 0, '[]', '{}', ?, ?, ?)`,
      );
      for (const repo of data.repositories) {
        const owner = repo.fullName.split("/")[0]!;
        insertRepo.run(repo.nodeId, repo.fullName, owner, repo.origin, repo.origin === "owned" ? 1 : 0, repo.origin === "starred" ? 1 : 0, repo.status, now, now);
      }
      const insertCapability = store.db.prepare(
        `INSERT INTO capabilities (repo_node_id, path, id, kind, name, origin, tier, flags, card, card_sha, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'T1', ?, ?, ?, ?)`,
      );
      for (const capability of data.capabilities) {
        const repo = data.repositories.find((r) => r.nodeId === capability.repo)!;
        const card = { name: capability.name, fullName: repo.fullName, ...capability.card };
        insertCapability.run(
          capability.repo,
          capability.path,
          `gh:${repo.fullName}#${capability.path}`,
          capability.kind,
          capability.name,
          capability.origin,
          JSON.stringify(capability.flags),
          JSON.stringify(card),
          `sha-${capability.repo}-${capability.path}`,
          now,
        );
      }
    });
  } finally {
    store.close();
  }
}
