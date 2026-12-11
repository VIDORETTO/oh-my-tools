import { serveStdio, type StdioServerHandle } from "@modelcontextprotocol/server/stdio";
import { createOmtServer, type OmtServerDeps } from "./server.ts";

/**
 * Serves the 2025 and 2026-07-28 eras over this process's stdio (S6). stdout carries
 * protocol only (OT-001); diagnostics go to stderr. Ends when the client closes stdin.
 */
export function serveOmtStdio(deps: OmtServerDeps, options: { onerror?: (error: Error) => void } = {}): StdioServerHandle {
  return serveStdio(() => createOmtServer(deps), { onerror: options.onerror ?? ((error) => process.stderr.write(`omt mcp: ${error.message}\n`)) });
}
