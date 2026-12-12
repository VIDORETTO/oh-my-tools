import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claudeCodeAdapter } from "../src/adapters/claude-code.ts";
import { getJsonValue } from "../src/editors/json.ts";
import { installHarness, uninstallHarness } from "../src/engine.ts";
import { readManifest, sha256 } from "../src/manifest.ts";
import { addCalls, FAKE_HOOK, fakeEnv, fakeProactivity, snapshot, type FakeEnv } from "./helpers.ts";

let env: FakeEnv;
let pro: ReturnType<typeof fakeProactivity>;
beforeEach(() => {
  env = fakeEnv();
  pro = fakeProactivity();
});
afterEach(() => env.cleanup());

const settings = () => join(env.home, ".claude", "settings.json");
const ctx = () => ({ ...env.ctx, hook: FAKE_HOOK, proactivity: pro });
const hooks = (): any[] => (getJsonValue(readFileSync(settings(), "utf8"), ["hooks", "UserPromptSubmit"]) as any[]) ?? [];
const ours = (list: any[]) => list.filter((g) => g.hooks?.some((h: any) => h.command === FAKE_HOOK.command && h.args?.[0] === FAKE_HOOK.args[0]));

const USER_SETTINGS = `{
  // my settings
  "theme": "dark",
  "permissions": { "allow": ["Bash(git status)"] },
  "hooks": {
    "UserPromptSubmit": [
      // mine
      { "hooks": [{ "type": "command", "command": "my-hook" }] }
    ],
    "Stop": [{ "hooks": [{ "type": "command", "command": "bye" }] }]
  }
}
`;
const seed = (text = USER_SETTINGS) => {
  mkdirSync(join(env.home, ".claude"), { recursive: true });
  writeFileSync(settings(), text);
};

describe("omt install claude-code --proactive (AC-025)", () => {
  it("without the flag no hook is written and the settings file is not even created", async () => {
    const result = await installHarness(claudeCodeAdapter, ctx());
    expect(result.status).toBe("installed");
    expect(existsSync(settings())).toBe(false);
    expect(pro.state.calls).toEqual([]);
  });

  it("adds exactly one UserPromptSubmit hook in exec form with a 5 s timeout, keeping the user's settings, comments and hooks", async () => {
    seed();
    const result = await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect(result.status).toBe("installed");
    const text = readFileSync(settings(), "utf8");
    expect(text).toContain("// my settings");
    expect(text).toContain("// mine");
    expect(getJsonValue(text, ["theme"])).toBe("dark");
    expect(getJsonValue(text, ["hooks", "Stop"])).toEqual([{ hooks: [{ type: "command", command: "bye" }] }]);
    const list = hooks();
    expect(list).toHaveLength(2);
    expect(list[0].hooks[0].command).toBe("my-hook");
    expect(ours(list)).toEqual([{ hooks: [{ type: "command", command: FAKE_HOOK.command, args: FAKE_HOOK.args, timeout: 5 }] }]);
    expect(result.verify?.ok).toBe(true);
  });

  it("sets proactivity to contextual through the preference seam, remembers its id, and backs the settings up", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect(pro.state.level).toBe("contextual");
    const entry = readManifest(env.ctx.fs, env.dataDir).entries["claude-code"]!;
    expect(entry.hook).toMatchObject({ configPath: settings(), preferenceId: "p-001" });
    const file = entry.files.find((f) => f.role === "settings")!;
    expect(file.beforeHash).toBe(sha256(USER_SETTINGS));
    expect(readFileSync(file.backup!, "utf8")).toBe(USER_SETTINGS);
  });

  it("installing twice with the flag changes nothing", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    const before = snapshot(settings());
    const second = await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect(second.status).toBe("unchanged");
    expect(snapshot(settings())).toEqual(before);
    expect(pro.state.calls).toEqual(["enable"]);
    expect(ours(hooks())).toHaveLength(1);
  });

  it("a later install without the flag leaves the hook alone", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    const second = await installHarness(claudeCodeAdapter, ctx());
    expect(second.status).toBe("unchanged");
    expect(ours(hooks())).toHaveLength(1);
  });

  it("--dry-run lists the hook and the preference and writes nothing", async () => {
    seed();
    const before = snapshot(settings());
    const result = await installHarness(claudeCodeAdapter, ctx(), { proactive: true, dryRun: true });
    expect(result.status).toBe("planned");
    const targets = result.plan!.changes.map((c) => `${c.target} ${c.summary}`).join("\n");
    expect(targets).toContain("settings.json");
    expect(targets).toMatch(/proactivity/i);
    expect(snapshot(settings())).toEqual(before);
    expect(pro.state.calls).toEqual([]);
    expect(addCalls(env)).toHaveLength(0);
  });
});

describe("uninstall removes the hook and, only if omt set it, the preference (AC-025)", () => {
  it("gives back the exact settings bytes and removes the preference omt added", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    const result = await uninstallHarness(claudeCodeAdapter, ctx());
    expect(result.warnings).toEqual([]);
    expect(readFileSync(settings(), "utf8")).toBe(USER_SETTINGS);
    expect(pro.state.calls).toEqual(["enable", "disable:p-001"]);
    expect(pro.state.level).toBe("on_request");
  });

  it("removes a settings file that omt created from nothing", async () => {
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect(ours(hooks())).toHaveLength(1);
    await uninstallHarness(claudeCodeAdapter, ctx());
    expect(existsSync(settings())).toBe(false);
  });

  it("when the user edited settings.json after install, only the omt hook leaves and the user is told", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    writeFileSync(settings(), readFileSync(settings(), "utf8").replace('"theme": "dark"', '"theme": "light"'));
    const result = await uninstallHarness(claudeCodeAdapter, ctx());
    expect(result.warnings.join(" ")).toMatch(/changed since/i);
    const text = readFileSync(settings(), "utf8");
    expect(getJsonValue(text, ["theme"])).toBe("light");
    expect(ours(hooks())).toHaveLength(0);
    expect(hooks()[0].hooks[0].command).toBe("my-hook");
  });

  it("a hook group the user changed is left in place with a warning", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    writeFileSync(settings(), readFileSync(settings(), "utf8").replace('"timeout": 5', '"timeout": 99'));
    const result = await uninstallHarness(claudeCodeAdapter, ctx());
    expect(result.warnings.join(" ")).toMatch(/hook .*changed since install/i);
    expect(hooks().some((g) => g.hooks?.[0]?.timeout === 99)).toBe(true);
  });

  it("keeps a proactivity level the user had already chosen, on install and on uninstall", async () => {
    const mine = fakeProactivity({ level: "proactive", explicit: true });
    const c = { ...env.ctx, hook: FAKE_HOOK, proactivity: mine };
    await installHarness(claudeCodeAdapter, c, { proactive: true });
    expect(readManifest(env.ctx.fs, env.dataDir).entries["claude-code"]!.hook?.preferenceId).toBeUndefined();
    await uninstallHarness(claudeCodeAdapter, c);
    expect(mine.state.level).toBe("proactive");
    expect(mine.state.calls.some((x) => x.startsWith("disable"))).toBe(false);
  });

  it("does not override an explicit on_request: the hook goes in, stays silent, and the plan says so", async () => {
    const mine = fakeProactivity({ level: "on_request", explicit: true });
    const c = { ...env.ctx, hook: FAKE_HOOK, proactivity: mine };
    const dry = await installHarness(claudeCodeAdapter, c, { proactive: true, dryRun: true });
    expect(dry.plan!.changes.map((x) => x.summary).join(" ")).toMatch(/already set proactivity to on_request/);
    await installHarness(claudeCodeAdapter, c, { proactive: true });
    expect(mine.state.level).toBe("on_request");
  });
});

describe("hook install safety", () => {
  it("is blocked, changing nothing, when the hook command is not known", async () => {
    const result = await installHarness(claudeCodeAdapter, { ...env.ctx, proactivity: pro }, { proactive: true });
    expect(result.status).toBe("blocked");
    expect(existsSync(env.dataDir)).toBe(false);
  });

  it("is blocked when settings.json cannot be parsed, and the file is untouched", async () => {
    seed("{ not json");
    const result = await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect(result.status).toBe("blocked");
    expect(readFileSync(settings(), "utf8")).toBe("{ not json");
    expect(addCalls(env)).toHaveLength(0);
  });

  it("an old omt hook (other path) is replaced, not duplicated", async () => {
    seed();
    await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    const moved = { ...ctx(), hook: { command: "D:/node.exe", args: ["D:/omt/hook.ts"] } };
    const result = await installHarness(claudeCodeAdapter, moved, { proactive: true });
    expect(result.status).toBe("installed");
    const list = hooks();
    expect(list.filter((g) => g.hooks?.some((h: any) => h.command === "D:/node.exe"))).toHaveLength(1);
    expect(ours(list)).toHaveLength(0);
    expect(list.some((g) => g.hooks?.[0]?.command === "my-hook")).toBe(true);
  });

  it("verify reports a missing hook", async () => {
    seed();
    const { entry } = await installHarness(claudeCodeAdapter, ctx(), { proactive: true });
    expect((await claudeCodeAdapter.verify(ctx(), entry)).ok).toBe(true);
    writeFileSync(settings(), USER_SETTINGS);
    const broken = await claudeCodeAdapter.verify(ctx(), entry);
    expect(broken.ok).toBe(false);
    expect(broken.checks.find((c) => !c.ok)?.name).toBe("hook");
  });
});
