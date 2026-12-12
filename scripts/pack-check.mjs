// `npm run pack:check`: builds, then lists what `npm pack --dry-run` would put in every package tarball and fails on
// anything that must never ship (tests, local eval data, env files, sources, build info).
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FORBIDDEN = [/(^|\/)test\//, /(^|\/)eval\/local/, /golden.*\.toml$/, /(^|\/)\.env/, /(^|\/)src\//, /\.tsbuildinfo$/, /\.test\./, /(^|\/)fixtures\//, /\.db(-wal|-shm)?$/, /\.tgz$/, /src-backup$/];
let failed = false;
let total = 0;
for (const name of readdirSync(join(root, "packages"))) {
  const run = spawnSync("npm pack --dry-run --json", { cwd: join(root, "packages", name), shell: true, encoding: "utf8" });
  if (run.status !== 0) {
    console.error(run.stderr);
    process.exit(1);
  }
  const [info] = JSON.parse(run.stdout);
  const bad = info.files.map((f) => f.path).filter((p) => FORBIDDEN.some((re) => re.test(p)));
  total += info.size;
  console.log(`${info.name}@${info.version}: ${info.files.length} files, ${(info.size / 1024).toFixed(1)} kB packed, ${(info.unpackedSize / 1024).toFixed(1)} kB unpacked${bad.length ? `  FORBIDDEN: ${bad.join(", ")}` : ""}`);
  if (bad.length) failed = true;
}
console.log(`total packed: ${(total / 1024).toFixed(1)} kB`);
process.exit(failed ? 1 : 0);
