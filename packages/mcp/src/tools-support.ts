import type { McpServer } from "@modelcontextprotocol/server";
import { isOmtError, type Feedback, type PreferenceStore, type Project } from "@oh-my-tools/core";
import type { OmtServerDeps } from "./server.ts";

export type ToolResult = { content: { type: "text"; text: string }[]; structuredContent?: Record<string, unknown>; isError?: true };

/** Turns an `OmtError` into a tool error the agent can read (code, message, hint, suggestions); anything else is a bug and rethrows. */
export function failure(error: unknown): ToolResult {
  if (!isOmtError(error)) throw error;
  const detail = { code: error.code, message: error.message, ...(error.hint ? { hint: error.hint } : {}), ...(error.suggestions ? { suggestions: error.suggestions } : {}) };
  return { isError: true, content: [{ type: "text", text: `${error.code}: ${error.message}` }], structuredContent: { error: detail } };
}

export function ok(structured: Record<string, unknown>, text?: string): ToolResult {
  return { content: [{ type: "text", text: text ?? JSON.stringify(structured, null, 2) }], structuredContent: structured };
}

/** What each tool module receives. */
export interface ToolContext {
  server: McpServer;
  deps: OmtServerDeps;
  preferences: PreferenceStore;
  feedback: Feedback;
  project: Project | null;
  harness: () => string | undefined;
  audit: (action: string, summary: string, details?: Record<string, unknown>) => void;
}
