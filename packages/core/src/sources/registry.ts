import { OmtError } from "../errors.ts";
import type { SourceAdapter } from "./adapter.ts";

/**
 * Sources available to `createCatalog`, keyed by adapter id (FR-005, AC-045). The composition point
 * (the CLI, a script, an extension) registers them; the core never imports a source package.
 * Sources passed in `CreateCatalogOptions.sources` take precedence over this registry.
 */
const sources = new Map<string, SourceAdapter>();

export function registerSource(adapter: SourceAdapter): void {
  if (sources.has(adapter.id)) {
    throw new OmtError("invalid_input", `A source with id "${adapter.id}" is already registered.`, { hint: "Unregister it first, or give the new source another id." });
  }
  sources.set(adapter.id, adapter);
}

/** Removes a source; returns whether one was registered under that id. */
export function unregisterSource(id: string): boolean {
  return sources.delete(id);
}

/** Registered sources, in registration order. */
export function registeredSources(): SourceAdapter[] {
  return [...sources.values()];
}
