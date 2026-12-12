import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { segment, workspacePatterns } from "../../src/extract/segment.ts";
import { agentToolkit, fictionalCollections } from "../fixtures/toolkits/toolkits.ts";

const paths = (tree: Record<string, string>) => Object.keys(tree);
const found = (tree: Record<string, string>, options = {}) => segment(paths(tree), options).map((s) => s.path);

describe("segmentation by structure (FR-014, AC-044)", () => {
  it("AC-044: collections named ferramentas/ and pacotes/ yield their children with a README or manifest", () => {
    expect(found(fictionalCollections)).toEqual(["ferramentas/conversor", "ferramentas/extrator-pdf", "pacotes/cores", "pacotes/datas"]);
  });

  it("AC-044: the result does not depend on the collection names", () => {
    const renamed = Object.fromEntries(Object.entries(fictionalCollections).map(([path, text]) => [path.replace(/^ferramentas\//, "qzx/").replace(/^pacotes\//, "wvk/"), text]));
    expect(found(renamed)).toEqual(["qzx/conversor", "qzx/extrator-pdf", "wvk/cores", "wvk/datas"]);
  });

  it("AC-044: the source has no list of collection names other than the reinforcing ones of MASTER §12.3", () => {
    const source = readFileSync(new URL("../../src/extract/segment.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/ferramentas|pacotes|kits|video/);
  });

  it("AC-009: kits/, skills/ and video/ children become separate capabilities, even a single child", () => {
    expect(found(agentToolkit)).toEqual(["kits/a", "skills/b", "video/c", "video/d"]);
  });

  it("a folder whose children mostly lack a README or manifest is not a collection", () => {
    const tree = { "lib/a/README.md": "#", "lib/b/x.ts": "", "lib/c/y.ts": "", "lib/d/z.ts": "" };
    expect(found(tree)).toEqual([]);
  });

  it("the root is not a collection and files at the root are not capabilities", () => {
    expect(found({ "README.md": "#", "package.json": "{}", "src/index.ts": "" })).toEqual([]);
  });

  it("hidden, dependency and test-data folders are skipped", () => {
    const tree = { ".github/a/README.md": "#", "node_modules/x/package.json": "{}", "test/fixtures/p/package.json": "{}", "tools/x/README.md": "#" };
    expect(found(tree)).toEqual(["tools/x"]);
  });

  it("a capability owns its subtree: nested collections inside it are not split", () => {
    const tree = { "tools/x/README.md": "#", "tools/x/plugins/p/README.md": "#", "tools/x/plugins/q/README.md": "#" };
    expect(found(tree)).toEqual(["tools/x"]);
  });

  it("S2: a folder with its own SKILL.md is a capability outside any collection, and still owns its subtree", () => {
    const tree = { "README.md": "#", "template/SKILL.md": "---\nname: t\n---", "spec/a.md": "", "skills/a/SKILL.md": "x", "skills/a/inner/SKILL.md": "x", "docs/guide/a.md": "" };
    expect(segment(Object.keys(tree)).map((s) => [s.path, s.reason])).toEqual([
      ["skills/a", "marker"],
      ["template", "marker"],
    ]);
  });

  it("S2: SKILL.md inside ignored folders is not a marker", () => {
    expect(found({ "node_modules/x/SKILL.md": "x", "test/fixtures/s/SKILL.md": "x" })).toEqual([]);
  });

  it("workspace members are capabilities even outside a collection", () => {
    const tree = { "README.md": "#", "core/package.json": "{}", "core/src/a.ts": "", "cli/package.json": "{}", "misc/a.ts": "", "misc/b.ts": "", "misc/c/x.ts": "" };
    expect(found(tree, { workspaces: ["core", "cli"] })).toEqual(["cli", "core"]);
    expect(found(tree, { workspaces: ["*", "!cli"] })).toEqual(["core"]);
  });

  it("reads workspace patterns from npm, pnpm, Cargo and uv manifests", () => {
    const files = new Map([
      ["package.json", JSON.stringify({ workspaces: ["packages/*"] })],
      ["pnpm-workspace.yaml", "packages:\n  - 'apps/*'\n  - \"libs/**\"\nonlyBuilt: []\n"],
      ["Cargo.toml", '[workspace]\nmembers = ["crates/*"]\nexclude = ["crates/old"]\n'],
      ["pyproject.toml", '[tool.uv.workspace]\nmembers = ["py/*"]\n'],
    ]);
    expect(workspacePatterns(files)).toEqual(["packages/*", "apps/*", "libs/**", "crates/*", "!crates/old", "py/*"]);
    expect(workspacePatterns(new Map([["package.json", JSON.stringify({ workspaces: { packages: ["a/*"] } })]]))).toEqual(["a/*"]);
    expect(workspacePatterns(new Map([["package.json", "{ broken"]]))).toEqual([]);
  });
});
