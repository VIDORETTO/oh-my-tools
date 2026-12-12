import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse } from "smol-toml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codexAdapter } from "../../src/adapters/codex.ts";
import { ohMyPiAdapter } from "../../src/adapters/oh-my-pi.ts";
import { opencodeAdapter } from "../../src/adapters/opencode.ts";
import { piAdapter } from "../../src/adapters/pi.ts";
import { installHarness, uninstallHarness } from "../../src/engine.ts";
import { getJsonValue, parseJsonc, setJsonValue } from "../../src/editors/json.ts";
import { manifestPath, readManifest, sha256 } from "../../src/manifest.ts";
import type { HarnessAdapter } from "../../src/types.ts";
import { fakeEnv, FAKE_MCP, FAKE_SKILL, snapshot, type FakeEnv } from "../helpers.ts";

const fixture = (name: string): string => readFileSync(join(import.meta.dirname, "..", "fixtures", name), "utf8");

interface Case {
  name: string;
  adapter: HarnessAdapter;
  bin: string;
  harnessDir: (home: string) => string;
  config: (home: string) => string;
  original: string;
  /** The entry omt must have written, read back from the config text. */
  entry: (text: string) => unknown;
  expected: unknown;
  /** Config text where an `omt` entry that is not ours already exists. */
  foreign: (text: string) => string;
  /** The user adds one more server after install. */
  userAdds: (text: string) => string;
  userServers: (text: string) => string[];
}

const jsonServers = (key: (t: string) => unknown) => (t: string) => Object.keys((key(t) as object) ?? {}).filter((k) => k !== "omt");

const cases: Case[] = [
  {
    name: "codex",
    adapter: codexAdapter,
    bin: "codex",
    harnessDir: (h) => join(h, ".codex"),
    config: (h) => join(h, ".codex", "config.toml"),
    original: fixture("codex-config.toml"),
    entry: (t) => (parse(t) as any).mcp_servers.omt,
    expected: { command: FAKE_MCP.command, args: FAKE_MCP.args, startup_timeout_sec: 30, tool_timeout_sec: 60 },
    foreign: (t) => `${t}\n[mcp_servers.omt]\ncommand = "someone-else"\n`,
    userAdds: (t) => `${t}\n[mcp_servers.later]\ncommand = "later"\n`,
    userServers: (t) => Object.keys((parse(t) as any).mcp_servers).filter((k) => k !== "omt"),
  },
  {
    name: "opencode",
    adapter: opencodeAdapter,
    bin: "opencode",
    harnessDir: (h) => join(h, ".config", "opencode"),
    config: (h) => join(h, ".config", "opencode", "opencode.json"),
    original: fixture("opencode.jsonc"),
    entry: (t) => getJsonValue(t, ["mcp", "servers", "omt"]),
    expected: { type: "local", command: [FAKE_MCP.command, ...FAKE_MCP.args], timeout: { startup: 30000 } },
    foreign: (t) => setJsonValue(t, ["mcp", "servers", "omt"], { type: "local", command: ["someone-else"] }),
    userAdds: (t) => setJsonValue(t, ["mcp", "servers", "later"], { type: "local", command: ["later"] }),
    userServers: (t) => Object.keys((getJsonValue(t, ["mcp", "servers"]) as object) ?? {}).filter((k) => k !== "omt"),
  },
  {
    name: "pi",
    adapter: piAdapter,
    bin: "pi",
    harnessDir: (h) => join(h, ".pi"),
    config: (h) => join(h, ".pi", "agent", "mcp.json"),
    original: fixture("pi-mcp.json"),
    entry: (t) => getJsonValue(t, ["mcpServers", "omt"]),
    expected: { command: FAKE_MCP.command, args: FAKE_MCP.args },
    foreign: (t) => setJsonValue(t, ["mcpServers", "omt"], { command: "someone-else" }),
    userAdds: (t) => setJsonValue(t, ["mcpServers", "later"], { command: "later" }),
    userServers: jsonServers((t) => getJsonValue(t, ["mcpServers"])),
  },
  {
    name: "oh-my-pi",
    adapter: ohMyPiAdapter,
    bin: "omp",
    harnessDir: (h) => join(h, ".omp"),
    config: (h) => join(h, ".omp", "agent", "mcp.json"),
    original: fixture("omp-mcp.json"),
    entry: (t) => getJsonValue(t, ["mcpServers", "omt"]),
    expected: { command: FAKE_MCP.command, args: FAKE_MCP.args },
    foreign: (t) => setJsonValue(t, ["mcpServers", "omt"], { command: "someone-else" }),
    userAdds: (t) => setJsonValue(t, ["mcpServers", "later"], { command: "later" }),
    userServers: jsonServers((t) => getJsonValue(t, ["mcpServers"])),
  },
];

let env: FakeEnv;
beforeEach(() => {
  env = fakeEnv();
  env.setClaude(false);
});
afterEach(() => env.cleanup());

const skillFile = () => join(env.home, ".agents", "skills", "omt", "SKILL.md");
const seed = (c: Case, text = c.original) => {
  mkdirSync(dirname(c.config(env.home)), { recursive: true });
  writeFileSync(c.config(env.home), text);
};
const read = (c: Case) => readFileSync(c.config(env.home), "utf8");

describe.each(cases)("$name adapter", (c) => {
  it("is absent with no command and no folder, and writes nothing (AC-022)", async () => {
    const result = await installHarness(c.adapter, env.ctx);
    expect(result.status).toBe("absent");
    expect(result.detection.detail).toMatch(/not found/);
    expect(existsSync(env.dataDir)).toBe(false);
    expect(existsSync(join(env.home, ".agents"))).toBe(false);
  });

  it("is detected by its command or by its folder", async () => {
    env.setBinary(c.bin, true);
    expect((await c.adapter.detect(env.ctx)).present).toBe(true);
    env.setBinary(c.bin, false);
    mkdirSync(c.harnessDir(env.home), { recursive: true });
    expect((await c.adapter.detect(env.ctx)).present).toBe(true);
  });

  it("adds the omt entry, keeps the user's file and entries, installs the skill, backs up and records (AC-019)", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    const result = await installHarness(c.adapter, env.ctx);
    expect(result.status).toBe("installed");
    expect(result.verify?.ok).toBe(true);
    expect(c.entry(read(c))).toEqual(c.expected);
    expect(c.userServers(read(c)).length).toBeGreaterThan(0);
    expect(c.userServers(read(c))).toEqual(c.userServers(c.original));
    expect(readFileSync(skillFile(), "utf8")).toBe(FAKE_SKILL);
    const entry = readManifest(env.ctx.fs, env.dataDir).entries[c.name]!;
    const file = entry.files.find((f) => f.role === "mcp-config")!;
    expect(file.beforeHash).toBe(sha256(c.original));
    expect(readFileSync(file.backup!, "utf8")).toBe(c.original);
    expect(entry.files.some((f) => f.role === "skill" && f.path === skillFile())).toBe(true);
  });

  it("keeps the user's comments byte for byte", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    await installHarness(c.adapter, env.ctx);
    const comments = (t: string) => t.split(/\r?\n/).filter((l) => /^\s*(\/\/|#)/.test(l) && !/oh-my-tools/.test(l));
    expect(comments(read(c))).toEqual(comments(c.original));
  });

  it("creates the config file when the harness folder exists but the file does not", async () => {
    mkdirSync(c.harnessDir(env.home), { recursive: true });
    const result = await installHarness(c.adapter, env.ctx);
    expect(result.status).toBe("installed");
    expect(c.entry(read(c))).toEqual(c.expected);
    await uninstallHarness(c.adapter, env.ctx);
    expect(existsSync(c.config(env.home))).toBe(false);
    expect(existsSync(skillFile())).toBe(false);
  });

  it("installing twice changes nothing (AC-020)", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    await installHarness(c.adapter, env.ctx);
    const before = [c.config(env.home), skillFile(), manifestPath(env.dataDir)].map(snapshot);
    const second = await installHarness(c.adapter, env.ctx);
    expect(second.status).toBe("unchanged");
    expect([c.config(env.home), skillFile(), manifestPath(env.dataDir)].map(snapshot)).toEqual(before);
  });

  it("uninstall gives back the exact original bytes and removes the skill (AC-020)", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    await installHarness(c.adapter, env.ctx);
    const result = await uninstallHarness(c.adapter, env.ctx);
    expect(result.status).toBe("removed");
    expect(result.warnings).toEqual([]);
    expect(readFileSync(c.config(env.home), "utf8")).toBe(c.original);
    expect(existsSync(skillFile())).toBe(false);
    expect(existsSync(join(env.home, ".agents"))).toBe(false);
    expect(readManifest(env.ctx.fs, env.dataDir).entries[c.name]).toBeUndefined();
  });

  it("when the user edited the file after install, only the omt entry leaves and the user is told (AC-020)", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    await installHarness(c.adapter, env.ctx);
    writeFileSync(c.config(env.home), c.userAdds(read(c)));
    const result = await uninstallHarness(c.adapter, env.ctx);
    expect(result.warnings.join(" ")).toMatch(/changed since/i);
    expect(c.entry(read(c))).toBeUndefined();
    expect(c.userServers(read(c))).toEqual([...c.userServers(c.original), "later"]);
  });

  it("--dry-run lists the changes and writes nothing (AC-021)", async () => {
    seed(c);
    const before = snapshot(c.config(env.home));
    const result = await installHarness(c.adapter, env.ctx, { dryRun: true });
    expect(result.status).toBe("planned");
    expect(result.plan!.changes.map((x) => x.target)).toEqual(expect.arrayContaining([c.config(env.home), skillFile()]));
    expect(snapshot(c.config(env.home))).toEqual(before);
    expect(existsSync(env.dataDir)).toBe(false);
    expect(existsSync(join(env.home, ".agents"))).toBe(false);
  });

  it("refuses a different `omt` entry it did not install unless --force (AC-023)", async () => {
    seed(c, c.foreign(c.original));
    const before = snapshot(c.config(env.home));
    const refused = await installHarness(c.adapter, env.ctx);
    expect(refused.status).toBe("blocked");
    expect(refused.plan!.blocked).toMatch(/--force/);
    expect(snapshot(c.config(env.home))).toEqual(before);
    expect(existsSync(skillFile())).toBe(false);
    const forced = await installHarness(c.adapter, env.ctx, { force: true });
    expect(forced.status).toBe("installed");
    expect(c.entry(read(c))).toEqual(c.expected);
    expect(c.userServers(read(c))).toEqual(c.userServers(c.original));
  });

  it("refuses a config file it cannot parse and leaves it alone", async () => {
    seed(c, "{{{ not valid [[[");
    env.setBinary(c.bin, true);
    const result = await installHarness(c.adapter, env.ctx);
    expect(result.status).toBe("blocked");
    expect(readFileSync(c.config(env.home), "utf8")).toBe("{{{ not valid [[[");
  });

  it("verify reports what is wrong afterwards", async () => {
    seed(c);
    env.setBinary(c.bin, true);
    const { entry } = await installHarness(c.adapter, env.ctx);
    expect((await c.adapter.verify(env.ctx, entry)).ok).toBe(true);
    writeFileSync(c.config(env.home), c.original);
    const broken = await c.adapter.verify(env.ctx, entry);
    expect(broken.ok).toBe(false);
    expect(broken.checks.find((x) => !x.ok)?.name).toBe("mcp");
  });
});

describe("codex specifics", () => {
  const config = () => join(env.home, ".codex", "config.toml");
  const WIN = { command: "C:\\Program Files\\nodejs\\node.exe", args: ["C:\\Users\\Ana Souza\\omt\\packages\\cli\\src\\bin.ts", "mcp"] };

  it("writes Windows paths as single-quoted TOML literals that the parser reads back exactly, with no duplicate table", async () => {
    mkdirSync(join(env.home, ".codex"), { recursive: true });
    writeFileSync(config(), fixture("codex-config.toml"));
    await installHarness(codexAdapter, { ...env.ctx, mcp: WIN });
    const text = readFileSync(config(), "utf8");
    expect(text).toContain(`command = 'C:\\Program Files\\nodejs\\node.exe'`);
    expect(text).toContain(`'C:\\Users\\Ana Souza\\omt\\packages\\cli\\src\\bin.ts'`);
    expect((parse(text) as any).mcp_servers.omt).toMatchObject({ command: WIN.command, args: WIN.args });
    expect(text.match(/^\[mcp_servers\.omt\]/gm)).toHaveLength(1);
  });

  it("asks Codex to pass the Windows environment variables by name on win32 only", async () => {
    mkdirSync(join(env.home, ".codex"), { recursive: true });
    await installHarness(codexAdapter, { ...env.ctx, platform: "win32" });
    expect((parse(readFileSync(config(), "utf8")) as any).mcp_servers.omt.env_vars).toEqual(["SystemRoot", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]);
    await uninstallHarness(codexAdapter, env.ctx);
    await installHarness(codexAdapter, { ...env.ctx, platform: "linux" });
    expect((parse(readFileSync(config(), "utf8")) as any).mcp_servers.omt.env_vars).toBeUndefined();
  });

  it("keeps CRLF files CRLF and still restores them exactly", async () => {
    mkdirSync(join(env.home, ".codex"), { recursive: true });
    const crlf = fixture("codex-config.toml").replace(/\r?\n/g, "\r\n");
    writeFileSync(config(), crlf);
    await installHarness(codexAdapter, env.ctx);
    expect(readFileSync(config(), "utf8")).not.toMatch(/[^\r]\n/);
    await uninstallHarness(codexAdapter, env.ctx);
    expect(readFileSync(config(), "utf8")).toBe(crlf);
  });

  it("--force over a hand-written [mcp_servers.omt] (with its sub-table) leaves exactly one table", async () => {
    mkdirSync(join(env.home, ".codex"), { recursive: true });
    writeFileSync(config(), `${fixture("codex-config.toml")}\n[mcp_servers.omt]\ncommand = "old"\n\n[mcp_servers.omt.env]\nA = "1"\n\n[other]\nkeep = true\n`);
    await installHarness(codexAdapter, env.ctx, { force: true });
    const text = readFileSync(config(), "utf8");
    expect(text.match(/^\[mcp_servers\.omt/gm)).toHaveLength(1);
    const doc = parse(text) as any;
    expect(doc.mcp_servers.omt.env).toBeUndefined();
    expect(doc.other.keep).toBe(true);
    expect(doc.mcp_servers.node_repl.env.EXAMPLE_TIMEOUT_MS).toBe("1000");
  });

  it("honours CODEX_HOME, even outside the home folder", async () => {
    const elsewhere = join(env.root, "elsewhere", "codex-home");
    mkdirSync(elsewhere, { recursive: true });
    const ctx = { ...env.ctx, env: { CODEX_HOME: elsewhere } };
    const result = await installHarness(codexAdapter, ctx);
    expect(result.status).toBe("installed");
    expect(existsSync(join(elsewhere, "config.toml"))).toBe(true);
    expect(existsSync(join(env.home, ".codex"))).toBe(false);
  });
});

describe("opencode specifics", () => {
  const dir = () => join(env.home, ".config", "opencode");

  it("writes a V2 entry that satisfies the OpenCode config schema for local MCP servers", async () => {
    mkdirSync(dir(), { recursive: true });
    await installHarness(opencodeAdapter, env.ctx);
    const text = readFileSync(join(dir(), "opencode.json"), "utf8");
    const entry = getJsonValue(text, ["mcp", "servers", "omt"]) as Record<string, any>;
    const schema = JSON.parse(fixture("opencode-mcp-local.schema.json"))["$defs"]["Mcp.LocalConfigEncoded"];
    expect(Object.keys(entry).every((k) => k in schema.properties)).toBe(true);
    expect(schema.required.every((k: string) => k in entry)).toBe(true);
    expect(entry.type).toBe("local");
    expect(entry.command.every((x: unknown) => typeof x === "string")).toBe(true);
    expect(Object.keys(entry.timeout).every((k) => k in schema.properties.timeout.properties)).toBe(true);
    expect(parseJsonc(text).errors).toEqual([]);
  });

  it("prefers opencode.jsonc when it exists and leaves opencode.json alone", async () => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(join(dir(), "opencode.jsonc"), "// mine\n{}\n");
    writeFileSync(join(dir(), "opencode.json"), "{}\n");
    const result = await installHarness(opencodeAdapter, env.ctx, { dryRun: true });
    expect(result.plan!.changes[0]!.target).toBe(join(dir(), "opencode.jsonc"));
    expect(result.plan!.changes[0]!.summary).toMatch(/Both opencode\.json and opencode\.jsonc/);
    await installHarness(opencodeAdapter, env.ctx);
    expect(readFileSync(join(dir(), "opencode.jsonc"), "utf8")).toContain("// mine");
    expect(readFileSync(join(dir(), "opencode.json"), "utf8")).toBe("{}\n");
  });

  it("a V1-style `mcp.omt` that is not ours blocks the install, and --force moves it to V2 without leaving the old one", async () => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(join(dir(), "opencode.json"), JSON.stringify({ mcp: { omt: { type: "local", command: ["old"] } } }, null, 2));
    expect((await installHarness(opencodeAdapter, env.ctx)).status).toBe("blocked");
    await installHarness(opencodeAdapter, env.ctx, { force: true });
    const text = readFileSync(join(dir(), "opencode.json"), "utf8");
    expect(getJsonValue(text, ["mcp", "omt"])).toBeUndefined();
    expect(getJsonValue(text, ["mcp", "servers", "omt", "type"])).toBe("local");
  });

  it("honours XDG_CONFIG_HOME", async () => {
    const xdg = join(env.root, "xdg");
    mkdirSync(join(xdg, "opencode"), { recursive: true });
    await installHarness(opencodeAdapter, { ...env.ctx, env: { XDG_CONFIG_HOME: xdg } });
    expect(existsSync(join(xdg, "opencode", "opencode.json"))).toBe(true);
  });
});

describe("pi specifics", () => {
  it("honours PI_CODING_AGENT_DIR", async () => {
    const agent = join(env.root, "pi-agent");
    mkdirSync(agent, { recursive: true });
    env.setBinary("pi", true);
    await installHarness(piAdapter, { ...env.ctx, env: { PI_CODING_AGENT_DIR: agent } });
    expect(getJsonValue(readFileSync(join(agent, "mcp.json"), "utf8"), ["mcpServers", "omt", "command"])).toBe(FAKE_MCP.command);
    expect(existsSync(join(env.home, ".pi"))).toBe(false);
  });
});

describe("the skill under ~/.agents/skills is shared by Codex, OpenCode, Pi and oh-my-pi", () => {
  const all = [codexAdapter, opencodeAdapter, piAdapter, ohMyPiAdapter];
  const dirs = [".codex", join(".config", "opencode"), ".pi", ".omp"];

  it("installs once, is kept while another harness uses it, and goes with the last one", async () => {
    for (const d of dirs) mkdirSync(join(env.home, d), { recursive: true });
    for (const adapter of all) expect((await installHarness(adapter, env.ctx)).status).toBe("installed");
    expect(readFileSync(skillFile(), "utf8")).toBe(FAKE_SKILL);
    // A second install of any of them is a no-op.
    expect((await installHarness(piAdapter, env.ctx)).status).toBe("unchanged");

    const first = await uninstallHarness(codexAdapter, env.ctx);
    expect(first.removed.join(" ")).toMatch(/Kept .*SKILL\.md: another harness still uses it/);
    expect(existsSync(skillFile())).toBe(true);
    await uninstallHarness(opencodeAdapter, env.ctx);
    await uninstallHarness(piAdapter, env.ctx);
    expect(existsSync(skillFile())).toBe(true);
    const last = await uninstallHarness(ohMyPiAdapter, env.ctx);
    expect(last.warnings).toEqual([]);
    expect(existsSync(skillFile())).toBe(false);
    expect(existsSync(join(env.home, ".agents"))).toBe(false);
  });

  it("a different skill file at the shared path that omt did not write blocks every one of them", async () => {
    mkdirSync(join(env.home, ".pi"), { recursive: true });
    mkdirSync(dirname(skillFile()), { recursive: true });
    writeFileSync(skillFile(), "someone's skill");
    const result = await installHarness(piAdapter, env.ctx);
    expect(result.status).toBe("blocked");
    expect(readFileSync(skillFile(), "utf8")).toBe("someone's skill");
    expect(existsSync(join(env.home, ".pi", "agent", "mcp.json"))).toBe(false);
  });

  it("an updated skill text keeps every owner's record in step, so uninstall does not call it an edit", async () => {
    for (const d of [".pi", ".omp"]) mkdirSync(join(env.home, d), { recursive: true });
    await installHarness(piAdapter, env.ctx);
    await installHarness(ohMyPiAdapter, env.ctx);
    const v2 = { ...env.ctx, skill: `${FAKE_SKILL}v2\n` };
    expect((await installHarness(piAdapter, v2)).status).toBe("installed");
    expect(readFileSync(skillFile(), "utf8")).toBe(v2.skill);
    const result = await uninstallHarness(ohMyPiAdapter, env.ctx);
    expect(result.warnings).toEqual([]);
  });
});
