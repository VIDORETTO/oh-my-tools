import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createCatalog, createFeedback, createPreferenceStore, type PreferenceStore, type Catalog, type Feedback } from "@oh-my-tools/core";
import { createOmtServer, createReloadableCatalog, type BackgroundSync } from "../src/index.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

export interface Session {
  client: Client;
  dataDir: string;
  catalog: Catalog;
  feedback: Feedback;
  preferences: PreferenceStore;
  close(): Promise<void>;
}

export interface SessionOptions {
  sync?: BackgroundSync;
  clientName?: string;
  /** Reuse a data dir (a "restart" of the server over the same files). */
  dataDir?: string;
}

/** The real server over the fictional catalog (F1 fixture), connected to a real client in process (2025 era). */
export async function openSession(options: SessionOptions = {}): Promise<Session> {
  const owned = options.dataDir === undefined;
  const dataDir = options.dataDir ?? mkdtempSync(join(tmpdir(), "omt-mcp-"));
  if (owned) loadFictionalCatalog(join(dataDir, "index.db"));
  // One session-enabled store shared by the catalog and the server, as `omt mcp` wires it.
  const preferences = createPreferenceStore({ dataDir, session: true });
  const reloadable = createReloadableCatalog(() => createCatalog({ env: { OMT_DATA_DIR: dataDir }, preferences }));
  const catalog = reloadable.catalog;
  const feedback = createFeedback({ dataDir });
  const server = createOmtServer({ catalog, preferences, feedback, onConfigChanged: reloadable.reload, ...(options.sync === undefined ? {} : { sync: options.sync }) });
  const client = new Client({ name: options.clientName ?? "test-client", version: "0.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  return {
    client,
    dataDir,
    catalog,
    feedback,
    preferences,
    async close() {
      await client.close();
      await server.close();
      if (owned) rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
