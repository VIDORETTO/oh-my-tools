import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createCatalog } from "@oh-my-tools/core";
import { createOmtServer } from "../src/index.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

export interface Session {
  client: Client;
  dataDir: string;
  close(): Promise<void>;
}

/** The real server over the fictional catalog (F1 fixture), connected to a real client in process (2025 era). */
export async function openSession(): Promise<Session> {
  const dataDir = mkdtempSync(join(tmpdir(), "omt-mcp-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
  const catalog = createCatalog({ env: { OMT_DATA_DIR: dataDir } });
  const server = createOmtServer({ catalog });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  return {
    client,
    dataDir,
    async close() {
      await client.close();
      await server.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
