import { CLIENT_INFO_META_KEY } from "@modelcontextprotocol/server";

/** Raw client names that map to one stable id (checked in order; the first pattern that matches wins). */
const KNOWN: readonly [RegExp, string][] = [
  [/^claude[\s_-]*code/, "claude-code"],
  [/^codex/, "codex"],
  [/^opencode/, "opencode"],
  [/^oh[\s_-]*my[\s_-]*pi/, "oh-my-pi"],
  [/^pi($|[\s_-])/, "pi"],
];

/** A client name as a stable harness id: known harnesses get their id; anything else is lowercased, sanitized and capped at 64. */
export function normalizeHarnessName(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const lower = name.trim().toLowerCase();
  for (const [pattern, id] of KNOWN) if (pattern.test(lower)) return id;
  const clean = lower.replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return clean === "" ? undefined : clean;
}

interface Ctx {
  mcpReq?: { envelope?: Record<string, unknown> | undefined } | undefined;
}

/**
 * The calling harness. 2026-07-28 era: each request carries the client info in its `_meta` envelope (`ctx.mcpReq.envelope`).
 * 2025 era: the `initialize` handshake (`getClientVersion`). Last resort: `OMT_HARNESS`, which the installer may set in the server entry.
 */
export function resolveHarness(ctx: Ctx | undefined, handshake: () => { name?: string } | undefined, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const info = ctx?.mcpReq?.envelope?.[CLIENT_INFO_META_KEY] as { name?: unknown } | undefined;
  return normalizeHarnessName(info?.name) ?? normalizeHarnessName(handshake()?.name) ?? normalizeHarnessName(env["OMT_HARNESS"]);
}
