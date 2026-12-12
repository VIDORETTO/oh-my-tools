import { serveStdio, type StdioServerHandle } from "@modelcontextprotocol/server/stdio";
import { createOmtServer, type OmtServerDeps } from "./server.ts";

/**
 * Serves the 2025 and 2026-07-28 eras over this process's stdio (S6). stdout carries
 * protocol only (OT-001); diagnostics go to stderr. Ends when the client closes stdin.
 *
 * With `deps.sync`, a catalog whose last sync is older than 24 h is refreshed in the background (FR-014).
 * That check runs after the connection is up and is never awaited, so it cannot delay the handshake.
 */
export function serveOmtStdio(deps: OmtServerDeps, options: { onerror?: (error: Error) => void } = {}): StdioServerHandle {
  const onerror = options.onerror ?? ((error: Error) => void process.stderr.write(`omt mcp: ${error.message}\n`));
  const handle = serveStdio(() => createOmtServer(deps), { onerror });
  const sync = deps.sync;
  if (sync !== undefined) {
    setImmediate(() => {
      void deps.catalog.status().then(
        (status) => void sync.startIfStale(status.lastSync),
        (error: unknown) => onerror(error instanceof Error ? error : new Error(String(error))),
      );
    });
  }
  return handle;
}
