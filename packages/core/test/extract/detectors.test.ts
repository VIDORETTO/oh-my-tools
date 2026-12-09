import { describe, expect, it } from "vitest";
import { BUILTIN_DETECTORS, detectKind, filesToRead, type Detector, type DetectorContext } from "../../src/extract/detectors/index.ts";
import { detectorCases, type FileTree } from "../fixtures/toolkits/toolkits.ts";

function context(files: FileTree): DetectorContext {
  return { files: new Map(Object.entries(files)), paths: Object.keys(files) };
}

describe("detectors (AC-010, MASTER §12.2)", () => {
  for (const [name, { files, kind }] of Object.entries(detectorCases)) {
    it(`${name} → ${kind}`, () => {
      expect(detectKind(context(files)).kind).toBe(kind);
    });
  }

  it("S2: a folder bundling two or more skills with a README is an agent-kit even without AGENTS.md", () => {
    const kit = { "README.md": "# kit\n", "skills/a/SKILL.md": "---\nname: a\n---", "skills/b/SKILL.md": "---\nname: b\n---" };
    expect(detectKind(context(kit))).toEqual({ kind: "agent-kit", signals: ["nested-skills", "README"] });
    expect(detectKind(context({ "README.md": "# kit\n", "skills/a/SKILL.md": "---\nname: a\n---" })).kind).toBe("reference");
    expect(detectKind(context({ "skills/a/SKILL.md": "x", "skills/b/SKILL.md": "x" })).kind).toBe("reference");
  });

  it("records the signal that decided the kind", () => {
    expect(detectKind(context(detectorCases["node-cli"]!.files)).signals).toEqual(["package.json#bin"]);
    expect(detectKind(context(detectorCases["mcp-node-sdk"]!.files)).signals).toEqual(["package.json#mcp-sdk"]);
  });

  it("an unreadable manifest does not decide: invalid package.json and TOML fall through", () => {
    expect(detectKind(context({ "package.json": "{ not json", "README.md": "# x\n" })).kind).toBe("reference");
    expect(detectKind(context({ "pyproject.toml": "[project\nname =", "README.md": "# x\n" })).kind).toBe("reference");
  });

  it("a manifest seen in the tree but not read (binary or too large) does not decide", () => {
    const ctx: DetectorContext = { files: new Map(), paths: ["package.json", "README.md"] };
    expect(detectKind(ctx).kind).toBe("reference");
  });

  it("is extensible: a registered detector with higher priority wins", () => {
    const workflow: Detector = {
      id: "workflow",
      priority: 200,
      reads: ["flow.json"],
      detect: (ctx) => (ctx.files.has("flow.json") ? { kind: "reference", signals: ["flow.json"] } : null),
    };
    const files = { "flow.json": "{}", "package.json": JSON.stringify({ bin: "x" }) };
    expect(detectKind(context(files), [...BUILTIN_DETECTORS, workflow]).signals).toEqual(["flow.json"]);
    expect(filesToRead(Object.keys(files), [workflow])).toContain("flow.json");
  });

  it("reads only the manifests and description files a detector needs", () => {
    const paths = ["README.md", "package.json", "src/index.ts", "SKILL.md", "assets/logo.png", "Cargo.toml"];
    expect(filesToRead(paths).sort()).toEqual(["Cargo.toml", "README.md", "SKILL.md", "package.json"]);
  });
});
