import { BUILTIN_DETECTORS } from "./builtin.ts";
import type { Detection, Detector, DetectorContext } from "./types.ts";

export type { CapabilityKind, Detection, Detector, DetectorContext } from "./types.ts";
export { BUILTIN_DETECTORS, frontmatter, packageJson, pyproject } from "./builtin.ts";

/** Files read for every capability, besides what the detectors ask for: the description sources. */
const ALWAYS_READ = ["README.md", "readme.md", "README", "README.markdown", "SKILL.md", "package.json", "pyproject.toml"];

/** Paths (relative to the capability directory) worth reading, as present in the tree. */
export function filesToRead(paths: readonly string[], detectors: readonly Detector[] = BUILTIN_DETECTORS): string[] {
  const wanted = new Set([...ALWAYS_READ, ...detectors.flatMap((detector) => detector.reads)].map((name) => name.toLowerCase()));
  return paths.filter((path) => wanted.has(path.toLowerCase()));
}

/**
 * Runs every detector; the matching one with the highest priority wins. The
 * fallback (`reference`) always matches, so a directory always gets a kind.
 */
export function detectKind(context: DetectorContext, detectors: readonly Detector[] = BUILTIN_DETECTORS): Detection {
  let best: { detector: Detector; detection: Detection } | null = null;
  for (const detector of detectors) {
    if (best !== null && detector.priority <= best.detector.priority) continue;
    const detection = detector.detect(context);
    if (detection) best = { detector, detection };
  }
  return best?.detection ?? { kind: "reference", signals: ["no-detector"] };
}
