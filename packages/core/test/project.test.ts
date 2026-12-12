import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveProject } from "@oh-my-tools/core";

let base: string;

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "omt-project-")));
});
afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function repo(name: string, remote?: string): string {
  const dir = join(base, name);
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  if (remote !== undefined) git(dir, "remote", "add", "origin", remote);
  return dir;
}

const sameDir = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

describe("resolveProject", () => {
  it("ssh remote git@github.com:Ana/Kit.git → id github.com/ana/kit and the repository root", () => {
    const root = repo("kit", "git@github.com:Ana/Kit.git");
    const project = resolveProject(root);
    expect(project?.id).toBe("github.com/ana/kit");
    expect(sameDir(project?.root ?? "", root)).toBe(true);
  });

  it("https remote, .git suffix and credentials are normalized", () => {
    const root = repo("web", "https://user:secret@GitHub.com/Ana/Kit.git");
    expect(resolveProject(root)?.id).toBe("github.com/ana/kit");
    expect(JSON.stringify(resolveProject(root))).not.toContain("secret");
  });

  it("from a subdirectory the root is the repository root", () => {
    const root = repo("kit2", "https://github.com/ana/kit2");
    const sub = join(root, "a", "b");
    mkdirSync(sub, { recursive: true });
    const project = resolveProject(sub);
    expect(sameDir(project?.root ?? "", root)).toBe(true);
    expect(project?.id).toBe("github.com/ana/kit2");
  });

  it("without a remote the id is the absolute root path", () => {
    const root = repo("local");
    const project = resolveProject(root);
    expect(sameDir(project?.id ?? "", project?.root ?? "x")).toBe(true);
    expect(sameDir(project?.root ?? "", root)).toBe(true);
  });

  it("outside a repository → null", () => {
    const plain = join(base, "plain");
    mkdirSync(plain);
    expect(resolveProject(plain)).toBeNull();
  });

  it("a directory that does not exist → null", () => {
    expect(resolveProject(join(base, "missing"))).toBeNull();
  });
});
