// Build helper: copies the runtime-loaded non-TS files next to the compiled JS, or cleans build output.
//   node scripts/copy-assets.mjs         copy packages/core/src/store/migrations/*.sql -> dist/store/migrations
//   node scripts/copy-assets.mjs clean   remove every package's dist/ and tsbuildinfo
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packages = readdirSync(join(root, "packages"));

if (process.argv[2] === "clean") {
  for (const p of packages) {
    rmSync(join(root, "packages", p, "dist"), { recursive: true, force: true });
    rmSync(join(root, "packages", p, "tsconfig.build.tsbuildinfo"), { force: true });
  }
} else {
  const from = join(root, "packages/core/src/store/migrations");
  const to = join(root, "packages/core/dist/store/migrations");
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) if (name.endsWith(".sql")) cpSync(join(from, name), join(to, name));
}
