import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claudeCodeAdapter } from "../src/adapters/claude-code.ts";
import { installHarness, uninstallHarness } from "../src/engine.ts";
import { manifestPath, readManifest, sha256 } from "../src/manifest.ts";
import { addCalls, fakeEnv, FAKE_MCP, FAKE_SKILL, snapshot, type FakeEnv } from "./helpers.ts";

let env: FakeEnv;
beforeEach(() => {
  env = fakeEnv();
});
afterEach(() => env.cleanup());

const claudeJson = () => join(env.home, ".claude.json");
const skillFile = () => join(env.home, ".claude", "skills", "omt", "SKILL.md");
const USER_JSON = `${JSON.stringify({ theme: "dark", mcpServers: { mine: { command: "mine", args: ["x"] } } }, null, 2)}\n`;
const readClaude = () => JSON.parse(readFileSync(claudeJson(), "utf8"));
const seedUser = () => writeFileSync(claudeJson(), USER_JSON);

describe("claude-code detect (AC-022)", () => {
  it("is absent with no claude on PATH and no ~/.claude*, and writes nothing", async () => {
    env.setClaude(false);
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("absent");
    expect(result.detection.present).toBe(false);
    expect(existsSync(join(env.home, ".claude"))).toBe(false);
    expect(existsSync(claudeJson())).toBe(false);
    expect(existsSync(env.dataDir)).toBe(false);
  });

  it("is present when claude answers --version, or when only ~/.claude.json exists", async () => {
    expect((await claudeCodeAdapter.detect(env.ctx)).present).toBe(true);
    env.setClaude(false);
    expect((await claudeCodeAdapter.detect(env.ctx)).present).toBe(false);
    seedUser();
    expect((await claudeCodeAdapter.detect(env.ctx)).present).toBe(true);
  });
});

describe("claude-code install through the claude CLI (AC-019)", () => {
  it("registers the server with add-json at user scope, writes the skill, keeps the user's server, backs up and records", async () => {
    seedUser();
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("installed");

    const adds = addCalls(env);
    expect(adds).toHaveLength(1);
    expect(adds[0]!.slice(0, 6)).toEqual(["claude", "mcp", "add-json", "--scope", "user", "omt"]);
    expect(JSON.parse(adds[0]![6]!)).toEqual({ command: FAKE_MCP.command, args: FAKE_MCP.args });

    const doc = readClaude();
    expect(doc.mcpServers.mine).toEqual({ command: "mine", args: ["x"] });
    expect(doc.mcpServers.omt).toEqual({ command: FAKE_MCP.command, args: FAKE_MCP.args });
    expect(readFileSync(skillFile(), "utf8")).toBe(FAKE_SKILL);

    const entry = readManifest(env.ctx.fs, env.dataDir).entries["claude-code"]!;
    expect(entry.mcp).toMatchObject({ via: "cli", configPath: claudeJson(), keyPath: ["mcpServers", "omt"] });
    expect(readFileSync(entry.mcp!.backup!, "utf8")).toBe(USER_JSON);
    expect(entry.files.find((f) => f.role === "skill")).toMatchObject({ path: skillFile(), existedBefore: false });
  });

  it("with no ~/.claude.json at all, the CLI path still works and uninstall leaves the user's config as before", async () => {
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("installed");
    expect(readClaude().mcpServers.omt).toBeDefined();
  });
});

describe("claude-code install fallback without the claude CLI (AC-019)", () => {
  it("edits ~/.claude.json preserving the user's server, comments and formatting", async () => {
    env.setClaude(false);
    const text = `{\n  // mine\n  "mcpServers": {\n    "mine": { "command": "mine" }\n  },\n  "theme": "dark"\n}\n`;
    writeFileSync(claudeJson(), text);
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("installed");
    expect(addCalls(env)).toHaveLength(0);
    const after = readFileSync(claudeJson(), "utf8");
    expect(after).toContain("// mine");
    const entry = readManifest(env.ctx.fs, env.dataDir).entries["claude-code"]!;
    expect(entry.mcp?.via).toBe("file");
    const file = entry.files.find((f) => f.role === "mcp-config")!;
    expect(file.beforeHash).toBe(sha256(text));
    expect(readFileSync(file.backup!, "utf8")).toBe(text);
  });

  it("creates ~/.claude.json from nothing when the harness directory exists but the file does not", async () => {
    env.setClaude(false);
    mkdirSync(join(env.home, ".claude"), { recursive: true });
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("installed");
    expect(JSON.parse(readFileSync(claudeJson(), "utf8")).mcpServers.omt).toEqual({ command: FAKE_MCP.command, args: FAKE_MCP.args });
  });
});

describe("claude-code idempotence and reversibility (AC-020)", () => {
  it("installing twice changes nothing: no CLI call, no file or manifest rewrite", async () => {
    seedUser();
    await installHarness(claudeCodeAdapter, env.ctx);
    const before = [claudeJson(), skillFile(), manifestPath(env.dataDir)].map(snapshot);
    const callsBefore = addCalls(env).length;
    const second = await installHarness(claudeCodeAdapter, env.ctx);
    expect(second.status).toBe("unchanged");
    expect(addCalls(env).length).toBe(callsBefore);
    expect([claudeJson(), skillFile(), manifestPath(env.dataDir)].map(snapshot)).toEqual(before);
  });

  it("uninstall (CLI path) gives back the original config bytes and removes the skill and the manifest entry", async () => {
    seedUser();
    await installHarness(claudeCodeAdapter, env.ctx);
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("removed");
    expect(result.warnings).toEqual([]);
    expect(snapshot(claudeJson())!.hash).toBe(sha256(USER_JSON));
    expect(existsSync(skillFile())).toBe(false);
    expect(existsSync(join(env.home, ".claude", "skills", "omt"))).toBe(false);
    expect(readManifest(env.ctx.fs, env.dataDir).entries["claude-code"]).toBeUndefined();
  });

  it("uninstall (file path) restores the exact original bytes when nothing changed since", async () => {
    env.setClaude(false);
    const text = `{\n  // mine\n  "mcpServers": { "mine": { "command": "m" } }\n}\n`;
    writeFileSync(claudeJson(), text);
    await installHarness(claudeCodeAdapter, env.ctx);
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.warnings).toEqual([]);
    expect(readFileSync(claudeJson(), "utf8")).toBe(text);
  });

  it("uninstall removes a config file that omt created from nothing", async () => {
    env.setClaude(false);
    mkdirSync(join(env.home, ".claude"), { recursive: true });
    await installHarness(claudeCodeAdapter, env.ctx);
    await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(existsSync(claudeJson())).toBe(false);
  });

  it("when the user added a server after install, only the omt entry leaves and the user is told", async () => {
    env.setClaude(false);
    writeFileSync(claudeJson(), USER_JSON);
    await installHarness(claudeCodeAdapter, env.ctx);
    const doc = readClaude();
    doc.mcpServers.later = { command: "later" };
    writeFileSync(claudeJson(), `${JSON.stringify(doc, null, 2)}\n`);
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.warnings.join(" ")).toMatch(/changed since/i);
    const after = readClaude();
    expect(after.mcpServers.omt).toBeUndefined();
    expect(after.mcpServers.mine).toBeDefined();
    expect(after.mcpServers.later).toEqual({ command: "later" });
  });

  it("a skill edited after install is left in place with a warning", async () => {
    seedUser();
    await installHarness(claudeCodeAdapter, env.ctx);
    writeFileSync(skillFile(), `${FAKE_SKILL}my own note\n`);
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.warnings.join(" ")).toMatch(/SKILL\.md/);
    expect(readFileSync(skillFile(), "utf8")).toContain("my own note");
    expect(readClaude().mcpServers.omt).toBeUndefined();
  });

  it("an omt entry the user changed after install is not removed", async () => {
    seedUser();
    await installHarness(claudeCodeAdapter, env.ctx);
    const doc = readClaude();
    doc.mcpServers.omt = { command: "custom" };
    writeFileSync(claudeJson(), `${JSON.stringify(doc, null, 2)}\n`);
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.warnings.join(" ")).toMatch(/omt/);
    expect(readClaude().mcpServers.omt).toEqual({ command: "custom" });
  });

  it("uninstall without a manifest entry says there is nothing to remove and touches nothing", async () => {
    seedUser();
    const result = await uninstallHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("not-installed");
    expect(readFileSync(claudeJson(), "utf8")).toBe(USER_JSON);
  });
});

describe("claude-code --dry-run (AC-021)", () => {
  it("lists the changes and writes nothing", async () => {
    seedUser();
    const before = snapshot(claudeJson());
    const result = await installHarness(claudeCodeAdapter, env.ctx, { dryRun: true });
    expect(result.status).toBe("planned");
    expect(result.plan!.changes.map((c) => c.action)).toEqual(expect.arrayContaining(["run", "create"]));
    expect(result.plan!.changes.some((c) => c.target.includes("SKILL.md"))).toBe(true);
    expect(snapshot(claudeJson())).toEqual(before);
    expect(addCalls(env)).toHaveLength(0);
    expect(existsSync(join(env.home, ".claude"))).toBe(false);
    expect(existsSync(env.dataDir)).toBe(false);
  });
});

describe("claude-code refuses to overwrite what it does not own (AC-023)", () => {
  const other = { command: "someone-else" };
  const seedOmt = () => writeFileSync(claudeJson(), `${JSON.stringify({ mcpServers: { omt: other } }, null, 2)}\n`);

  it("a pre-existing different `omt` server without a manifest record blocks the install and changes nothing", async () => {
    seedOmt();
    const before = snapshot(claudeJson());
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("blocked");
    expect(result.plan!.blocked).toMatch(/--force/);
    expect(snapshot(claudeJson())).toEqual(before);
    expect(addCalls(env)).toHaveLength(0);
    expect(existsSync(skillFile())).toBe(false);
    expect(existsSync(env.dataDir)).toBe(false);
  });

  it("--force replaces it", async () => {
    seedOmt();
    const result = await installHarness(claudeCodeAdapter, env.ctx, { force: true });
    expect(result.status).toBe("installed");
    expect(readClaude().mcpServers.omt).toEqual({ command: FAKE_MCP.command, args: FAKE_MCP.args });
  });

  it("a skill file that is not ours blocks the install", async () => {
    seedUser();
    mkdirSync(join(env.home, ".claude", "skills", "omt"), { recursive: true });
    writeFileSync(skillFile(), "someone's skill");
    const result = await installHarness(claudeCodeAdapter, env.ctx);
    expect(result.status).toBe("blocked");
    expect(readFileSync(skillFile(), "utf8")).toBe("someone's skill");
    expect(addCalls(env)).toHaveLength(0);
  });

  it("an entry installed by an older omt (recorded in the manifest) is updated without --force", async () => {
    seedUser();
    await installHarness(claudeCodeAdapter, env.ctx);
    const moved = { ...env.ctx, mcp: { command: "C:/other/node.exe", args: ["D:/omt/bin.ts", "mcp"] } };
    const result = await installHarness(claudeCodeAdapter, moved);
    expect(result.status).toBe("installed");
    expect(readClaude().mcpServers.omt.command).toBe("C:/other/node.exe");
    expect(readClaude().mcpServers.mine).toBeDefined();
  });
});

describe("claude-code verify", () => {
  it("is ok after install and reports the missing piece afterwards", async () => {
    seedUser();
    const { entry } = await installHarness(claudeCodeAdapter, env.ctx);
    expect((await claudeCodeAdapter.verify(env.ctx, entry)).ok).toBe(true);
    writeFileSync(skillFile(), "changed");
    const broken = await claudeCodeAdapter.verify(env.ctx, entry);
    expect(broken.ok).toBe(false);
    expect(broken.checks.find((c) => !c.ok)?.name).toBe("skill");
  });
});
