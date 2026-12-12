// npm lifecycle helper (prepack/postpack) for every publishable package.
//
// In the repo each package.json points `exports`/`bin` at src/*.ts so Node runs the TypeScript directly (dev and tests).
// Node does not strip types under node_modules, so the published tarball must point at compiled dist/*.js. npm has no
// publishConfig override for `exports`, so `prepack` rewrites package.json for the tarball and `postpack` restores it.
//   prepack : build, check dist, back up package.json, rewrite exports/bin to dist, copy the root LICENSE
//   postpack: restore package.json from the backup, remove the copied LICENSE
import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = process.cwd();
const manifest = join(pkgDir, "package.json");
const backup = join(pkgDir, "package.json.src-backup");
const license = join(pkgDir, "LICENSE");

const toDist = (target) => target.replace(/^\.\/src\//, "./dist/");
const jsOf = (target) => toDist(target).replace(/\.ts$/, ".js");
const dtsOf = (target) => toDist(target).replace(/\.ts$/, ".d.ts");

function rewrite(json) {
  if (json.exports !== undefined) {
    json.exports = Object.fromEntries(
      Object.entries(json.exports).map(([key, target]) => [key, { types: dtsOf(target), default: jsOf(target) }]),
    );
  }
  // A bin that is already JS (e.g. cli/bin/omt.mjs, which picks src or dist itself) stays as is:
  // npm validates `bin` against the manifest before prepack runs, so it must exist in both forms.
  if (json.bin !== undefined) json.bin = Object.fromEntries(Object.entries(json.bin).map(([name, target]) => [name, target.endsWith(".ts") ? jsOf(target) : target]));
  return json;
}

if (process.argv[2] === "prepack") {
  if (existsSync(backup)) throw new Error(`${backup} exists: a previous pack was interrupted. Restore it over package.json first.`);
  const built = spawnSync("npm run build", { cwd: root, shell: true, stdio: "inherit" });
  if (built.status !== 0) throw new Error("build failed");
  const json = JSON.parse(readFileSync(manifest, "utf8"));
  for (const target of Object.values(json.exports ?? {}).concat(Object.values(json.bin ?? {}).filter((t) => t.endsWith(".ts")))) {
    if (!existsSync(join(pkgDir, jsOf(target)))) throw new Error(`${jsOf(target)} is missing after the build`);
  }
  copyFileSync(manifest, backup);
  writeFileSync(manifest, `${JSON.stringify(rewrite(json), null, 2)}\n`);
  copyFileSync(join(root, "LICENSE"), license);
} else if (process.argv[2] === "postpack") {
  if (existsSync(backup)) {
    rmSync(manifest, { force: true });
    renameSync(backup, manifest);
  }
  rmSync(license, { force: true });
} else {
  throw new Error("usage: pack-manifest.mjs prepack|postpack");
}
