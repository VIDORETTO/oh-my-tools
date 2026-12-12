import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addCalls, fakeEnv, FAKE_HOOK, FAKE_MCP, FAKE_SKILL, snapshot, type FakeEnv } from "../../harness/test/helpers.ts";
import { run } from "../src/run.ts";

let env: FakeEnv;
beforeEach(() => {
  env = fakeEnv();
});
afterEach(() => env.cleanup());

const claudeJson = () => join(env.home, ".claude.json");
const skillFile = () => join(env.home, ".claude", "skills", "omt", "SKILL.md");
const USER_JSON = `${JSON.stringify({ mcpServers: { mine: { command: "mine" } } }, null, 2)}\n`;

async function omt(argv: string[], harness: Record<string, unknown> = {}) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  // Every test injects home, fs and exec: nothing here can reach the real ~/.claude.
  const code = await run(argv, io, {
    env: { OMT_DATA_DIR: env.dataDir },
    harness: { home: env.home, fs: env.ctx.fs, exec: env.ctx.exec, mcp: FAKE_MCP, skill: FAKE_SKILL, hook: FAKE_HOOK, ...harness },
  });
  return { code, out, err };
}

describe("omt install claude-code (AC-019)", () => {
  it("registers the server through `claude mcp add-json`, installs the skill, and says how to undo", async () => {
    writeFileSync(claudeJson(), USER_JSON);
    const r = await omt(["install", "claude-code"]);
    expect(r.code).toBe(0);
    expect(addCalls(env)[0]!.slice(0, 6)).toEqual(["claude", "mcp", "add-json", "--scope", "user", "omt"]);
    expect(JSON.parse(readFileSync(claudeJson(), "utf8")).mcpServers.mine).toEqual({ command: "mine" });
    expect(readFileSync(skillFile(), "utf8")).toBe(FAKE_SKILL);
    expect(r.out).toContain("Claude Code");
    expect(r.out).toContain("omt uninstall claude-code");
    expect(existsSync(join(env.dataDir, "install-manifest.json"))).toBe(true);
  });

  it("writes an audit line for the install", async () => {
    await omt(["install", "claude-code"]);
    const lines = readFileSync(join(env.dataDir, "logs", "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.at(-1)).toMatchObject({ action: "install" });
    expect(lines.at(-1).summary).toContain("claude-code");
  });

  it("by default launches omt as <this node> <abs bin.ts> mcp (OT-006), never a bare `omt`", async () => {
    await omt(["install", "claude-code"], { mcp: undefined, skill: undefined });
    const json = JSON.parse(addCalls(env)[0]![6]!);
    expect(json.command).toBe(process.execPath);
    // FD-003: the node flag comes first, before the script, so the ExperimentalWarning never reaches harness logs.
    expect(json.args).toHaveLength(3);
    expect(json.args[0]).toBe("--disable-warning=ExperimentalWarning");
    expect(json.args[2]).toBe("mcp");
    expect(json.args[1]).toMatch(/packages[\\/]cli[\\/]src[\\/]bin\.ts$/);
    expect(existsSync(json.args[1])).toBe(true);
    const skill = readFileSync(skillFile(), "utf8");
    expect(skill).toMatch(/^---\nname: omt\n/);
    expect(skill).not.toContain("{{");
    expect(skill).toContain(`"${process.execPath.replace(/\\/g, "/")}" "--disable-warning=ExperimentalWarning" "${json.args[1].replace(/\\/g, "/")}" find`);
    // Idempotent: the rendered skill is the same bytes on the second run.
    expect((await omt(["install", "claude-code"], { mcp: undefined, skill: undefined })).out).toMatch(/already installed/i);
  });
});

describe("omt install: idempotence, --dry-run, absent harness, --force", () => {
  it("a second install says nothing changed", async () => {
    await omt(["install", "claude-code"]);
    const before = [claudeJson(), skillFile()].map(snapshot);
    const r = await omt(["install", "claude-code"]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/already installed/i);
    expect([claudeJson(), skillFile()].map(snapshot)).toEqual(before);
  });

  it("--dry-run lists the changes and writes nothing (AC-021)", async () => {
    writeFileSync(claudeJson(), USER_JSON);
    const before = snapshot(claudeJson());
    const r = await omt(["install", "claude-code", "--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/dry run/i);
    expect(r.out).toContain("SKILL.md");
    expect(r.out).toContain("add-json");
    expect(snapshot(claudeJson())).toEqual(before);
    expect(existsSync(join(env.home, ".claude"))).toBe(false);
    expect(existsSync(env.dataDir)).toBe(false);
  });

  it("a missing harness gives a plain message, exit 1 and no files (AC-022)", async () => {
    env.setClaude(false);
    const r = await omt(["install", "claude-code"]);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/Claude Code was not found/);
    expect(existsSync(env.dataDir)).toBe(false);
    expect(readdirOf(env.home)).toEqual([]);
  });

  it("--all installs into the harnesses that are present and lists the absent ones", async () => {
    const present = await omt(["install", "--all"]);
    expect(present.code).toBe(0);
    expect(present.out).toContain("Claude Code");
    env.setClaude(false);
    rmHome();
    const none = await omt(["install", "--all"]);
    expect(none.code).toBe(1);
    expect(none.err + none.out).toMatch(/not found/i);
  });

  it("refuses a different `omt` server it did not install unless --force (AC-023)", async () => {
    writeFileSync(claudeJson(), `${JSON.stringify({ mcpServers: { omt: { command: "other" } } }, null, 2)}\n`);
    const refused = await omt(["install", "claude-code"]);
    expect(refused.code).toBe(1);
    expect(refused.err).toContain("--force");
    expect(JSON.parse(readFileSync(claudeJson(), "utf8")).mcpServers.omt).toEqual({ command: "other" });
    const forced = await omt(["install", "claude-code", "--force"]);
    expect(forced.code).toBe(0);
    expect(JSON.parse(readFileSync(claudeJson(), "utf8")).mcpServers.omt.command).toBe(FAKE_MCP.command);
  });

  it("needs a harness name or --all, and rejects unknown names with the list of known ones", async () => {
    const none = await omt(["install"]);
    expect(none.code).toBe(2);
    const bad = await omt(["install", "emacs"]);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("claude-code");
  });
});

describe("omt install --all across harnesses", () => {
  it("installs into the harnesses that are present, lists the missing ones, and uninstall --all undoes it", async () => {
    env.setClaude(false);
    mkdirSync(join(env.home, ".codex"), { recursive: true });
    mkdirSync(join(env.home, ".pi"), { recursive: true });
    const r = await omt(["install", "--all"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Codex: installed");
    expect(r.out).toContain("Pi: installed");
    expect(r.out).toMatch(/Not found on this computer \(skipped\): .*Claude Code.*OpenCode.*oh-my-pi/);
    expect(existsSync(join(env.home, ".codex", "config.toml"))).toBe(true);
    expect(existsSync(join(env.home, ".pi", "agent", "mcp.json"))).toBe(true);
    const u = await omt(["uninstall", "--all"]);
    expect(u.code).toBe(0);
    expect(existsSync(join(env.home, ".codex", "config.toml"))).toBe(false);
    expect(existsSync(join(env.home, ".agents"))).toBe(false);
  });

  it("names every supported harness when the name is unknown", async () => {
    const bad = await omt(["install", "emacs"]);
    expect(bad.err).toMatch(/claude-code, codex, opencode, pi, oh-my-pi/);
  });
});

describe("omt uninstall (AC-020)", () => {
  it("takes out what install put in, keeps the user's server, audits it", async () => {
    writeFileSync(claudeJson(), USER_JSON);
    await omt(["install", "claude-code"]);
    const r = await omt(["uninstall", "claude-code"]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/removed/i);
    expect(readFileSync(claudeJson(), "utf8")).toBe(USER_JSON);
    expect(existsSync(skillFile())).toBe(false);
    const lines = readFileSync(join(env.dataDir, "logs", "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.at(-1)).toMatchObject({ action: "uninstall" });
  });

  it("warns when something was edited after install", async () => {
    await omt(["install", "claude-code"]);
    writeFileSync(skillFile(), "edited");
    const r = await omt(["uninstall", "claude-code"]);
    expect(r.code).toBe(0);
    expect(r.out + r.err).toMatch(/edited after install/);
  });

  it("says there is nothing to uninstall when omt never installed it, and --all handles every recorded harness", async () => {
    const none = await omt(["uninstall", "claude-code"]);
    expect(none.code).toBe(0);
    expect(none.out).toMatch(/nothing to uninstall/i);
    await omt(["install", "--all"]);
    const all = await omt(["uninstall", "--all"]);
    expect(all.code).toBe(0);
    expect(existsSync(skillFile())).toBe(false);
  });
});

function readdirOf(dir: string): string[] {
  return readdirSync(dir);
}
function rmHome(): void {
  rmSync(env.home, { recursive: true, force: true });
  mkdirSync(env.home, { recursive: true });
}

describe("omt install claude-code --proactive (AC-025)", () => {
  const settings = () => join(env.home, ".claude", "settings.json");
  const prefsFile = () => join(env.dataDir, "preferences.toml");
  const groups = () => JSON.parse(readFileSync(settings(), "utf8")).hooks.UserPromptSubmit as { hooks: { command: string; args: string[]; timeout: number }[] }[];

  it("without the flag there is no hook and no proactivity preference", async () => {
    await omt(["install", "claude-code"]);
    expect(existsSync(settings())).toBe(false);
    expect(existsSync(prefsFile())).toBe(false);
  });

  it("with the flag: one hook launched as <this node> <abs hook.ts>, proactivity = contextual, and uninstall takes both back", async () => {
    const r = await omt(["install", "claude-code", "--proactive"], { hook: undefined });
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/hook/i);
    const [group] = groups();
    expect(groups()).toHaveLength(1);
    expect(group!.hooks[0]).toMatchObject({ command: process.execPath, timeout: 5 });
    expect(group!.hooks[0]!.args).toHaveLength(2);
    expect(group!.hooks[0]!.args[0]).toBe("--disable-warning=ExperimentalWarning");
    expect(group!.hooks[0]!.args[1]).toMatch(/packages[\\/]cli[\\/]src[\\/]hook\.ts$/);
    expect(existsSync(group!.hooks[0]!.args[1]!)).toBe(true);
    expect(readFileSync(prefsFile(), "utf8")).toMatch(/kind = "proactivity"[\s\S]*level = "contextual"/);

    const u = await omt(["uninstall", "claude-code"]);
    expect(u.code).toBe(0);
    expect(existsSync(settings())).toBe(false);
    expect(readFileSync(prefsFile(), "utf8")).not.toContain("proactivity");
  });

  it("keeps a proactivity level the user already chose", async () => {
    mkdirSync(env.dataDir, { recursive: true });
    await omt(["prefs", "add", "proactivity", "--level", "on_request"]);
    const r = await omt(["install", "claude-code", "--proactive"]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/already set proactivity to on_request/);
    await omt(["uninstall", "claude-code"]);
    expect(readFileSync(prefsFile(), "utf8")).toContain('level = "on_request"');
  });

  it("--dry-run shows the hook and writes nothing", async () => {
    const r = await omt(["install", "claude-code", "--proactive", "--dry-run"]);
    expect(r.out).toContain("settings.json");
    expect(existsSync(settings())).toBe(false);
    expect(existsSync(prefsFile())).toBe(false);
  });

  it("is only for claude-code; with --all the other harnesses simply ignore it", async () => {
    const bad = await omt(["install", "codex", "--proactive"]);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("claude-code");
    const all = await omt(["install", "--all", "--proactive"]);
    expect(all.code).toBe(0);
    expect(groups()).toHaveLength(1);
  });
});
