import { claudeCodeAdapter } from "./adapters/claude-code.ts";
import type { HarnessAdapter } from "./types.ts";

/** Every harness omt can install into. TK-007 adds codex, opencode, pi and oh-my-pi here. */
export const adapters: readonly HarnessAdapter[] = [claudeCodeAdapter];

export const adapterIds: readonly string[] = adapters.map((a) => a.id);

export function getAdapter(id: string): HarnessAdapter | undefined {
  return adapters.find((a) => a.id === id);
}
