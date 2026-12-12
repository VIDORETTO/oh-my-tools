import { claudeCodeAdapter } from "./adapters/claude-code.ts";
import { codexAdapter } from "./adapters/codex.ts";
import { ohMyPiAdapter } from "./adapters/oh-my-pi.ts";
import { opencodeAdapter } from "./adapters/opencode.ts";
import { piAdapter } from "./adapters/pi.ts";
import type { HarnessAdapter } from "./types.ts";

/** Every harness omt can install into. */
export const adapters: readonly HarnessAdapter[] = [claudeCodeAdapter, codexAdapter, opencodeAdapter, piAdapter, ohMyPiAdapter];

export const adapterIds: readonly string[] = adapters.map((a) => a.id);

export function getAdapter(id: string): HarnessAdapter | undefined {
  return adapters.find((a) => a.id === id);
}
