import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adapters } from "@oh-my-tools/harness";
import { memoryKeyring, type ExecFn } from "@oh-my-tools/source-github/credentials";
import { addCalls, fakeEnv, FAKE_MCP, FAKE_SKILL, type FakeEnv } from "../../harness/test/helpers.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";
import { Store } from "../../core/src/store/store.ts";
import { handshake, type DoctorReport } from "../src/commands/doctor.ts";
import { run, type CliDeps } from "../src/run.ts";

// Starts the real `omt mcp` process (OT-002).
vi.setConfig({ testTimeout: 60_000 });

const BIN = join(import.meta.dirname, "../src/bin.ts");
const REAL_MCP = { command: process.execPath, args: [BIN, "mcp"] };

let env: FakeEnv;
beforeEach(() => {
  env = fakeEnv();
});
afterEach(() => env.cleanup());

const ghWithToken: ExecFn = async () => ({ stdout: "token\n" });
const ghMissing: ExecFn = async () => {
  throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
};
const modelInstalled = { info: async () => ({ name: "fake-model", origin: "x", license: "MIT", bytes: 1, installed: true }), download: async () => undefined };
const modelMissing = { info: async () => ({ name: "fake-model", origin: "x", license: "MIT", bytes: 1, installed: false }), download: async () => undefined };

function withCatalog(synced = true): void {
  loadFictionalCatalog(join(env.dataDir, "index.db"));
  if (!synced) return;
  const store = Store.open(join(env.dataDir, "index.db"), { create: false });
  store.db.prepare("INSERT INTO sync_state (source_id, last_run) VALUES ('github', '2026-12-10T00:00:00.000Z')").run();
  store.close();
}

async function omt(argv: string[], options: { mcp?: { command: string; args: string[] }; gh?: ExecFn; models?: CliDeps["models"] } = {}) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  const code = await run(argv, io, {
    env: { OMT_DATA_DIR: env.dataDir },
    // Home, fs and exec are injected: nothing here reads the real ~/.claude or the real vault.
    harness: { home: env.home, fs: env.ctx.fs, exec: env.ctx.exec, mcp: options.mcp ?? REAL_MCP, skill: FAKE_SKILL },
    github: { exec: options.gh ?? ghWithToken, keyring: memoryKeyring() },
    models: options.models ?? modelInstalled,
  });
  return { code, out, err };
}

const json = (out: string) => JSON.parse(out) as DoctorReport;
const section = (report: DoctorReport, id: string) => report.sections.find((s) => s.id === id)!;

describe("omt doctor (AC-024)", () => {
  it("healthy: Claude Code installed, the others not found, the real server answers the handshake, exit 0", async () => {
    withCatalog();
    expect((await omt(["install", "claude-code"])).code).toBe(0);

    const text = await omt(["doctor"]);
    expect(text.code, text.out).toBe(0);
    expect(text.out).toContain("Claude Code");
    expect(text.out).toContain("The server answered the handshake");
    expect(text.out).toMatch(/Everything looks fine/);
    for (const adapter of adapters.filter((a) => a.id !== "claude-code")) expect(text.out).toContain(`${adapter.label} was not found on this computer`);

    const report = json((await omt(["doctor", "--json"])).out);
    expect(report).toMatchObject({ ok: true, problems: 0 });
    expect(section(report, "harness:claude-code")).toMatchObject({ status: "ok", found: true, installed: true });
    expect(section(report, "harness:claude-code").checks.map((c) => c.name)).toEqual(["mcp", "skill", "server_path"]);
    expect(section(report, "mcp_server").checks[0]).toMatchObject({ name: "handshake", status: "ok" });
    expect(section(report, "find").checks[0]!.detail).toMatch(/took \d+ ms/);
    for (const adapter of adapters.filter((a) => a.id !== "claude-code")) {
      expect(section(report, `harness:${adapter.id}`)).toMatchObject({ status: "absent", found: false, installed: false });
    }
  });

  it("a server path that does not exist is reported as a problem with exit code 1", async () => {
    withCatalog();
    await omt(["install", "claude-code"], { mcp: FAKE_MCP });
    const text = await omt(["doctor"], { mcp: FAKE_MCP });
    expect(text.code).toBe(1);
    expect(text.out).toContain(`The server file ${FAKE_MCP.args[0]} does not exist`);
    expect(text.out).toMatch(/\d+ problem\(s\) found/);
    const report = json((await omt(["doctor", "--json"], { mcp: FAKE_MCP })).out);
    expect(report.ok).toBe(false);
    expect(section(report, "harness:claude-code").checks.find((c) => c.name === "server_path")).toMatchObject({ status: "problem" });
    expect(section(report, "mcp_server").status).toBe("problem");
  });

  it("an install that was damaged afterwards is a problem, and doctor changes nothing", async () => {
    withCatalog();
    await omt(["install", "claude-code"]);
    env.ctx.fs.removeFile(join(env.home, ".claude", "skills", "omt", "SKILL.md"));
    const callsBefore = addCalls(env).length;
    const r = await omt(["doctor", "--json"]);
    expect(r.code).toBe(1);
    expect(section(json(r.out), "harness:claude-code").checks.find((c) => c.name === "skill")).toMatchObject({ status: "problem" });
    expect(env.ctx.fs.exists(join(env.home, ".claude", "skills", "omt", "SKILL.md"))).toBe(false);
    expect(addCalls(env)).toHaveLength(callsBefore);
  });

  it("a harness that is present but not connected is a warning, not a problem", async () => {
    withCatalog();
    const r = await omt(["doctor", "--json"]);
    expect(r.code).toBe(0);
    const claude = section(json(r.out), "harness:claude-code");
    expect(claude).toMatchObject({ status: "warn", found: true, installed: false });
    expect(claude.checks[0]!.detail).toContain("omt install claude-code");
  });

  it("no catalog and no sign-in are problems; a missing search model recommends the download", async () => {
    const r = await omt(["doctor"], { gh: ghMissing, models: modelMissing });
    expect(r.code).toBe(1);
    expect(r.out).toContain("There is no catalog yet. Run `omt sync`");
    expect(r.out).toContain("You are not signed in to GitHub");
    expect(r.out).toContain("Run `omt init` to download it (recommended)");
    const report = json((await omt(["doctor", "--json"], { gh: ghMissing, models: modelMissing })).out);
    expect(section(report, "search_model").status).toBe("warn");
    expect(report.warnings).toBeGreaterThan(0);
  });

  it("a catalog with no finished sync is a problem", async () => {
    withCatalog(false);
    const r = await omt(["doctor", "--json"]);
    expect(section(json(r.out), "catalog").checks[0]!.detail).toContain("no sync has finished");
    expect(r.code).toBe(1);
  });
});

describe("handshake", () => {
  it("fails when the process stays silent past the timeout", async () => {
    const result = await handshake(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { ...process.env }, 400);
    expect(result).toEqual({ ok: false, detail: "The server did not answer within 0.4 s." });
  });

  it("fails when the process exits at once", async () => {
    const result = await handshake(process.execPath, ["-e", "process.exit(3)"], { ...process.env }, 5000);
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("exited (code 3)");
  });

  it("fails when the program cannot be started", async () => {
    const result = await handshake(join(tmpdir(), "no-such-program-omt"), [], { ...process.env }, 5000);
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("could not be started");
  });

  it("succeeds against the real server and names it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "omt-doctor-hs-"));
    try {
      writeFileSync(join(dir, "x"), "");
      const result = await handshake(process.execPath, [BIN, "mcp"], { ...process.env, OMT_DATA_DIR: dir });
      expect(result.ok).toBe(true);
      expect(result.detail).toMatch(/^The server answered the handshake \(.+\)\.$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
