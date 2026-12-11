import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Absolute path of the universal skill shipped with this package. */
export const skillAssetPath: string = fileURLToPath(new URL("../assets/skill/SKILL.md", import.meta.url));

export function loadSkill(): string {
  return readFileSync(skillAssetPath, "utf8");
}
