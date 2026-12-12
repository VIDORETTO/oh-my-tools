import { join } from "node:path";
import { resolveDataDir } from "./paths.ts";

export interface CatalogOptions {
  /** Data directory; defaults to `OMT_DATA_DIR` or the per-OS user data directory. */
  dataDir?: string;
  /** Environment used for defaults; defaults to `process.env`. */
  env?: Record<string, string | undefined>;
}

/** Files inside the data directory (MASTER §9.5). */
export interface CatalogPaths {
  dataDir: string;
  configFile: string;
  indexFile: string;
}

export function resolveCatalogPaths(options: CatalogOptions = {}): CatalogPaths {
  const dataDir = options.dataDir ?? resolveDataDir(options.env === undefined ? {} : { env: options.env });
  return {
    dataDir,
    configFile: join(dataDir, "config.toml"),
    indexFile: join(dataDir, "index.db"),
  };
}
