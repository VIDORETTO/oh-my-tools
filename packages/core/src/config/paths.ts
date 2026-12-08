import { homedir } from "node:os";
import { posix, win32 } from "node:path";

export const APP_DIR_NAME = "oh-my-tools";

export interface DataDirInput {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
  home?: string;
}

/**
 * Resolves the per-user data directory (MASTER §9.5) without touching the file system.
 * `OMT_DATA_DIR` overrides every platform default.
 */
export function resolveDataDir(input: DataDirInput = {}): string {
  const env = input.env ?? process.env;
  const platform = input.platform ?? process.platform;
  const override = env["OMT_DATA_DIR"];
  if (override) return override;

  const home = input.home ?? homedir();
  if (platform === "win32") {
    const appData = env["APPDATA"] || win32.join(home, "AppData", "Roaming");
    return win32.join(appData, APP_DIR_NAME);
  }
  if (platform === "darwin") {
    return posix.join(home, "Library", "Application Support", APP_DIR_NAME);
  }
  const xdg = env["XDG_DATA_HOME"] || posix.join(home, ".local", "share");
  return posix.join(xdg, APP_DIR_NAME);
}
