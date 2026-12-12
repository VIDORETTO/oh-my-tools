import { createHash } from "node:crypto";
import { join } from "node:path";
import type { HarnessFs, Manifest } from "./types.ts";

export const MANIFEST_FILE = "install-manifest.json";

export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Hash of a JSON value independent of key order, so "same server entry" survives re-serialisation by another program. */
export function hashJson(value: unknown): string {
  const canon = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(canon)
      : v !== null && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, canon(x)]))
        : v;
  return sha256(JSON.stringify(canon(value)));
}

export function manifestPath(dataDir: string): string {
  return join(dataDir, MANIFEST_FILE);
}

export function readManifest(fs: HarnessFs, dataDir: string): Manifest {
  const raw = fs.readFile(manifestPath(dataDir));
  if (raw === undefined) return { version: 1, entries: {} };
  const parsed = JSON.parse(raw.toString("utf8")) as Manifest;
  return { version: 1, entries: parsed.entries ?? {} };
}

export function writeManifest(fs: HarnessFs, dataDir: string, manifest: Manifest): void {
  fs.writeFile(manifestPath(dataDir), `${JSON.stringify(manifest, null, 2)}\n`);
}
