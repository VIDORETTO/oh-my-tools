import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createFeedback, estimateTokens, FindResultSchema } from "@oh-my-tools/core";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

// Real Node processes (OT-002): stdout purity and the 2026 era cannot be proven in process.
vi.setConfig({ testTimeout: 60_000 });

const BIN = join(import.meta.dirname, "../src/bin.ts");
let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-mcp-proc-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});
afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function childEnv(): Record<string, string> {
  return { ...(process.env as Record<string, string>), OMT_DATA_DIR: dataDir };
}

/** Sends raw JSON-RPC lines (2025 era) and returns every stdout line the server wrote. */
async function rawSession(requests: object[], waitForIds: number[]): Promise<string[]> {
  const child = spawn(process.execPath, [BIN, "mcp"], { env: childEnv(), stdio: ["pipe", "pipe", "pipe"] });
  child.stderr.resume();
  let out = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => (out += chunk));
  const exit = new Promise<number | null>((resolve) => child.on("close", resolve));
  for (const request of requests) child.stdin.write(`${JSON.stringify(request)}\n`);
  const deadline = Date.now() + 30_000;
  const answered = () => waitForIds.every((id) => out.split("\n").some((line) => line.includes(`"id":${id},`) || line.includes(`"id":${id}}`)));
  while (!answered() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
  child.stdin.end();
  await exit;
  return out.split("\n").filter((line) => line !== "");
}

describe("omt mcp (real process)", () => {
  it("AC-004: every stdout line is JSON-RPC, the five tools are listed and the instructions come in the 2025 initialize", async () => {
    const lines = await rawSession(
      [
        { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "raw", version: "0" } } },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
      ],
      [1, 2],
    );
    expect(lines.length).toBeGreaterThanOrEqual(2);
    const messages = lines.map((line) => JSON.parse(line) as { jsonrpc: string; id?: number; result?: Record<string, unknown> });
    for (const message of messages) expect(message.jsonrpc).toBe("2.0");
    const init = messages.find((message) => message.id === 1)!.result as { instructions?: string };
    expect(init.instructions).toMatch(/find_capabilities/);
    const tools = (messages.find((message) => message.id === 2)!.result as { tools: { name: string }[] }).tools;
    expect(tools.map((tool) => tool.name).sort()).toEqual(["catalog_status", "find_capabilities", "get_capability", "manage_preferences", "record_feedback"]);
    // Definitions budget (NFR-06, OT-002): the 5 tools.
    expect(estimateTokens(JSON.stringify(tools))).toBeLessThanOrEqual(1500);
  });

  it("serves a 2026-07-28 client (server/discover) and answers a find over stdio", async () => {
    const client = new Client({ name: "modern", version: "0" }, { versionNegotiation: { mode: "auto" } });
    const transport = new StdioClientTransport({ command: process.execPath, args: [BIN, "mcp"], env: childEnv(), stderr: "ignore" });
    await client.connect(transport);
    try {
      expect(client.getProtocolEra()).toBe("modern");
      const result = await client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
      const names = FindResultSchema.parse(result.structuredContent).items.map((item) => item.name);
      expect(names).toContain("pdf-extract");
      expect(client.getInstructions() ?? "").toMatch(/find_capabilities/);
    } finally {
      await client.close();
    }
  });

  it("FD-002: a 2026-era client's name reaches the suggested events as a stable harness id", async () => {
    const client = new Client({ name: "Claude Code", version: "2.0.0" }, { versionNegotiation: { mode: "auto" } });
    const transport = new StdioClientTransport({ command: process.execPath, args: [BIN, "mcp"], env: childEnv(), stderr: "ignore" });
    await client.connect(transport);
    try {
      expect(client.getProtocolEra()).toBe("modern");
      const result = await client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
      expect(FindResultSchema.parse(result.structuredContent).items.length).toBeGreaterThan(0);
    } finally {
      await client.close();
    }
    const events = createFeedback({ dataDir }).listEvents({ type: "suggested" });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((event) => event.harness === "claude-code")).toBe(true);
  });

  it("FD-002: OMT_HARNESS names the harness when the client gives no usable name", async () => {
    const client = new Client({ name: "", version: "0" }, { versionNegotiation: { mode: "auto" } });
    const transport = new StdioClientTransport({ command: process.execPath, args: [BIN, "mcp"], env: { ...childEnv(), OMT_HARNESS: "Codex" }, stderr: "ignore" });
    await client.connect(transport);
    try {
      await client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    } finally {
      await client.close();
    }
    const events = createFeedback({ dataDir }).listEvents({ type: "suggested" });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((event) => event.harness === "codex")).toBe(true);
  });

  it("a 2025 client connected through the SDK client gets the same tools", async () => {
    const client = new Client({ name: "legacy", version: "0" });
    const transport = new StdioClientTransport({ command: process.execPath, args: [BIN, "mcp"], env: childEnv(), stderr: "ignore" });
    await client.connect(transport);
    try {
      expect(client.getProtocolEra()).toBe("legacy");
      expect((await client.listTools()).tools).toHaveLength(5);
    } finally {
      await client.close();
    }
  });
});
