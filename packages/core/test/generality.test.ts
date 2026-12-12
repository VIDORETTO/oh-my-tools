import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * OT-007 / FR-028: shipped code must not know the author. Accounts, toolkits, user paths and folder
 * conventions come from configuration. The audit is the single place that names them: the author's
 * login, names and toolkit as SHA-256 of the lowercase word (no personal data in a versioned file),
 * and user paths and fixed collection names as patterns.
 */
const AUTHOR_WORDS: ReadonlyMap<string, string> = new Map([
  ["c66b41bd9a2f4411a97af2179cf96c6e6b1aa8208429eea28b1d02d38e5819f4", "author's GitHub login"],
  ["ff06535ac1029cca2fc2b86ac7355a7b4e0b8d839fc76b51d30833f4e1347ddc", "author's first name"],
  ["08130b32cdabc282dde791aec1c580444738f1ef2ac1d18c8649f2f31f532572", "author's short name"],
  ["5d14f2e1cd76f834afa439250fed04143a91661cb0703dd03f7484f8eeb021b3", "author's toolkit repository"],
]);

const AUTHOR_PATTERNS: readonly { name: string; pattern: RegExp }[] = [
  { name: "Windows user folder", pattern: /[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9._-]+/ },
  { name: "Unix home folder", pattern: /\/(home|Users)\/[a-z][a-z0-9._-]+\//i },
  { name: "fixed collection folder names", pattern: /["'`](skills|agents|prompts|ferramentas|pacotes)\/["'`]/ },
];

function authorWord(line: string): string | undefined {
  for (const word of line.toLowerCase().match(/[a-z0-9][a-z0-9_-]*/g) ?? []) {
    const name = AUTHOR_WORDS.get(createHash("sha256").update(word).digest("hex"));
    if (name !== undefined) return name;
  }
  return undefined;
}

const ROOT = join(import.meta.dirname, "..", "..", "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|js|mjs|cjs|sql|json)$/.test(entry) ? [path] : [];
  });
}

function packageSources(): string[] {
  const packages = join(ROOT, "packages");
  return readdirSync(packages)
    .map((name) => join(packages, name, "src"))
    .filter((src) => {
      try {
        return statSync(src).isDirectory();
      } catch {
        return false;
      }
    })
    .flatMap(sourceFiles);
}

describe("generality audit (OT-007, FR-028)", () => {
  it("scans every packages/*/src file", () => {
    const files = packageSources().map((file) => relative(ROOT, file).replaceAll("\\", "/"));
    expect(files).toContain("packages/core/src/catalog.ts");
    expect(files.some((file) => file.startsWith("packages/cli/src/"))).toBe(true);
    expect(files.some((file) => file.startsWith("packages/source-github/src/"))).toBe(true);
  });

  it("the patterns catch what they are meant to catch", () => {
    const samples = ["C:\\Users\\someone\\x", "/home/someone/x", 'join(root, "skills/")'];
    for (const sample of samples) expect(AUTHOR_PATTERNS.some(({ pattern }) => pattern.test(sample))).toBe(true);
    expect(AUTHOR_WORDS.size).toBe(4);
    expect(authorWord("a generic owner/repo line")).toBeUndefined();
  });

  it("finds no author identifier in packages/*/src", () => {
    const hits: string[] = [];
    for (const file of packageSources()) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        const word = authorWord(line);
        if (word !== undefined) hits.push(`${relative(ROOT, file)}:${index + 1} ${word}`);
        for (const { name, pattern } of AUTHOR_PATTERNS) {
          if (pattern.test(line)) hits.push(`${relative(ROOT, file)}:${index + 1} ${name}: ${line.trim()}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });
});
