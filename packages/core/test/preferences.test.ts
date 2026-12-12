import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPreferenceStore, isOmtError, type NewPreference, type PreferenceStore, type Project } from "@oh-my-tools/core";

let dir: string;
let dataDir: string;
let project: Project;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "omt-prefs-"));
  dataDir = join(dir, "data");
  mkdirSync(join(dir, "repo-a"));
  project = { id: "github.com/empresa/app", root: join(dir, "repo-a") };
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const globalFile = () => join(dataDir, "preferences.toml");
const auditLines = () => (existsSync(join(dataDir, "logs", "audit.jsonl")) ? readFileSync(join(dataDir, "logs", "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { action: string; summary: string; details: { id: string } }) : []);

function failure(run: () => unknown): { code: string; message: string; hint?: string } {
  try {
    run();
  } catch (error) {
    if (isOmtError(error)) return { code: error.code, message: error.message, ...(error.hint === undefined ? {} : { hint: error.hint }) };
    throw error;
  }
  throw new Error("expected an OmtError");
}

const boostOwned: NewPreference = { kind: "boost", target: { origin: "owned" }, statement: "Priorize meus repositórios" };

describe("AC-008: persistence and scopes", () => {
  it("global preferences persist in readable TOML and survive a new store", () => {
    const store = createPreferenceStore({ dataDir });
    const { preference } = store.add({ ...boostOwned, created_by: "claude-code" });
    expect(preference).toMatchObject({ id: "p-001", kind: "boost", scope: "global", weight: 1.3, source: "user" });

    const text = readFileSync(globalFile(), "utf8");
    expect(text).toContain("version = 1");
    expect(text).toContain("[[preference]]");
    expect(text).toContain('id = "p-001"');
    expect(text).toContain('target = { origin = "owned" }');
    expect(text).toContain("weight = 1.3");
    expect(text).toContain('statement = "Priorize meus repositórios"');
    expect(createPreferenceStore({ dataDir }).list()).toEqual([preference]);
  });

  it("project preferences live in the project's own folder and only apply there", () => {
    const store = createPreferenceStore({ dataDir, project });
    const { preference } = store.add({ kind: "rule", effect: "only", scope: "project", target: { origin: "owned" } });
    expect(preference.scope).toBe("project:github.com/empresa/app");
    expect(readFileSync(join(project.root, ".oh-my-tools", "preferences.toml"), "utf8")).toContain('scope = "project:github.com/empresa/app"');
    expect(existsSync(globalFile())).toBe(false);

    expect(createPreferenceStore({ dataDir, project }).list()).toEqual([preference]);
    expect(createPreferenceStore({ dataDir, project: { id: "github.com/o/other", root: join(dir, "repo-b") } }).list()).toEqual([]);
    expect(createPreferenceStore({ dataDir }).list()).toEqual([]);
  });

  it("session preferences live in memory: gone with the store, never written", () => {
    const store = createPreferenceStore({ dataDir, session: true });
    const { preference } = store.add({ ...boostOwned, scope: "session" });
    expect(preference.scope).toBe("session");
    expect(store.list()).toEqual([preference]);
    expect(existsSync(globalFile())).toBe(false);
    expect(createPreferenceStore({ dataDir, session: true }).list()).toEqual([]);
  });

  it("list can be narrowed to one scope", () => {
    const store = createPreferenceStore({ dataDir, project, session: true });
    store.add(boostOwned);
    store.add({ kind: "block", target: { capability: "gh:a/b#" }, scope: "project" });
    store.add({ kind: "proactivity", level: "off", scope: "session" });
    expect(store.list({ scope: "global" }).map((p) => p.id)).toEqual(["p-001"]);
    expect(store.list({ scope: "project" }).map((p) => p.id)).toEqual(["p-002"]);
    expect(store.list({ scope: "session" }).map((p) => p.id)).toEqual(["p-003"]);
  });

  it("reads a hand-written file with a native datetime, like MASTER 14.5", () => {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(
      globalFile(),
      `version = 1

[[preference]]
id = "p-007"
kind = "boost"
scope = "global"
target = { origin = "owned" }
weight = 1.4
statement = "Priorize meus repositórios"
source = "user"
created_by = "claude-code"
created_at = 2026-12-07T15:10:00Z
`,
    );
    const [only] = createPreferenceStore({ dataDir }).list();
    expect(only).toMatchObject({ id: "p-007", weight: 1.4, created_at: "2026-12-07T15:10:00.000Z" });
    expect(createPreferenceStore({ dataDir }).add({ kind: "proactivity", level: "off" }).preference.id).toBe("p-008");
  });

  it("a broken file stops with preference_invalid instead of silently ignoring a block", () => {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(globalFile(), 'version = 1\n[[preference]]\nid = "p-001"\nkind = "teleport"\nscope = "global"\n');
    expect(failure(() => createPreferenceStore({ dataDir }).list()).code).toBe("preference_invalid");
    writeFileSync(globalFile(), "this = is not [ toml");
    expect(failure(() => createPreferenceStore({ dataDir }).list()).code).toBe("preference_invalid");
  });
});

describe("AC-009: conflicts and precedence", () => {
  it("refuses a block for the target a boost already holds in the same scope, naming the existing one", () => {
    const store = createPreferenceStore({ dataDir });
    store.add({ kind: "boost", target: { capability: "gh:a/b#" } });
    const before = readFileSync(globalFile(), "utf8");
    const error = failure(() => store.add({ kind: "block", target: { capability: "gh:a/b#" } }));
    expect(error.code).toBe("preference_conflict");
    expect(error.message).toContain("p-001");
    expect(error.hint).toBe("omt prefs rm p-001");
    expect(readFileSync(globalFile(), "utf8")).toBe(before);
  });

  it("refuses the same boost twice and two proactivity levels in one scope", () => {
    const store = createPreferenceStore({ dataDir });
    store.add(boostOwned);
    expect(failure(() => store.add({ ...boostOwned, weight: 1.1 })).code).toBe("preference_conflict");
    store.add({ kind: "proactivity", level: "off" });
    expect(failure(() => store.add({ kind: "proactivity", level: "proactive" })).message).toContain("p-002");
  });

  it("an `only` rule and an `exclude` rule for the same target conflict; a boost beside an `only` rule does not", () => {
    const store = createPreferenceStore({ dataDir });
    store.add({ kind: "rule", effect: "only", target: { origin: "owned" } });
    expect(failure(() => store.add({ kind: "rule", effect: "exclude", target: { origin: "owned" } })).code).toBe("preference_conflict");
    expect(store.add(boostOwned).preference.id).toBe("p-002");
  });

  it("different scopes are allowed: the most specific wins and explain says so", () => {
    const store = createPreferenceStore({ dataDir, project, session: true });
    const global = store.add({ kind: "boost", target: { origin: "starred" } }).preference;
    const added = store.add({ kind: "rule", effect: "exclude", target: { origin: "starred" }, scope: "project" });
    expect(added.overlaps.map((p) => p.id)).toEqual([global.id]);
    const sessionBoost = store.add({ kind: "boost", target: { origin: "starred" }, scope: "session" }).preference;

    const byId = Object.fromEntries(store.explain().map((entry) => [entry.preference.id, entry]));
    expect(byId[sessionBoost.id]).toMatchObject({ status: "active" });
    expect(byId[added.preference.id]).toMatchObject({ status: "overridden", overriddenBy: sessionBoost.id });
    expect(byId[global.id]).toMatchObject({ status: "overridden", overriddenBy: sessionBoost.id });
    expect(byId[global.id]!.reason).toContain(sessionBoost.id);
    expect(store.resolveEffective().preferences.map((p) => p.id)).toEqual([sessionBoost.id]);
  });

  it("a project block beats a global boost for the same capability; without the project the boost applies", () => {
    const target = { capability: "gh:a/b#" };
    createPreferenceStore({ dataDir }).add({ kind: "boost", target });
    const store = createPreferenceStore({ dataDir, project });
    const block = store.add({ kind: "block", target, scope: "project" }).preference;
    expect(store.resolveEffective().preferences.map((p) => p.id)).toEqual([block.id]);
    expect(store.resolveEffective({ project: null }).preferences.map((p) => p.kind)).toEqual(["boost"]);
  });

  it("the most specific scope with `only` rules replaces the others", () => {
    const store = createPreferenceStore({ dataDir, project });
    const global = store.add({ kind: "rule", effect: "only", target: { origin: "owned" } }).preference;
    const inProject = store.add({ kind: "rule", effect: "only", target: { owner: "empresa" }, scope: "project" }).preference;
    expect(store.resolveEffective().preferences.map((p) => p.id)).toEqual([inProject.id]);
    expect(store.explain(global.id)[0]).toMatchObject({ status: "overridden", overriddenBy: inProject.id });
  });

  it("proactivity defaults to on_request and the most specific scope sets it", () => {
    const store = createPreferenceStore({ dataDir, project });
    expect(store.resolveEffective().proactivity).toEqual({ level: "on_request", preference: null });
    store.add({ kind: "proactivity", level: "proactive" });
    expect(store.resolveEffective().proactivity.level).toBe("proactive");
    store.add({ kind: "proactivity", level: "off", scope: "project" });
    expect(store.resolveEffective().proactivity.level).toBe("off");
    expect(store.resolveEffective().preferences).toEqual([]);
  });
});

describe("AC-011: invalid input leaves the file untouched", () => {
  function expectInvalid(store: PreferenceStore, input: unknown, message: RegExp): void {
    const before = existsSync(globalFile()) ? readFileSync(globalFile(), "utf8") : null;
    const error = failure(() => store.add(input as NewPreference));
    expect(error.code).toBe("preference_invalid");
    expect(error.message).toMatch(message);
    expect(existsSync(globalFile()) ? readFileSync(globalFile(), "utf8") : null).toBe(before);
  }

  it("rejects an unknown kind", () => {
    expectInvalid(createPreferenceStore({ dataDir }), { kind: "teleport", target: { origin: "owned" } }, /Unknown preference kind "teleport".*boost, rule, block, proactivity/);
    expectInvalid(createPreferenceStore({ dataDir }), {}, /Unknown preference kind/);
  });

  it("rejects missing, empty or unknown targets", () => {
    const store = createPreferenceStore({ dataDir });
    expectInvalid(store, { kind: "boost" }, /target/);
    expectInvalid(store, { kind: "boost", target: {} }, /at least one of origin, topic, owner or capability/);
    expectInvalid(store, { kind: "boost", target: { origin: "mine" } }, /origin/);
    expectInvalid(store, { kind: "boost", target: { color: "red" } }, /unknown field "color"/);
    expectInvalid(store, { kind: "block", target: { origin: "owned" } }, /capability/);
    expectInvalid(store, { kind: "rule", effect: "only", target: { capability: "gh:a/b#" } }, /rule/);
    expectInvalid(store, { kind: "rule", effect: "maybe", target: { origin: "owned" } }, /effect/);
    expectInvalid(store, { kind: "boost", target: { origin: "owned" }, weight: 9 }, /weight/);
  });

  it("rejects a block for a capability the catalog does not have, when the store can check", () => {
    const store = createPreferenceStore({ dataDir, capabilityExists: (id) => id === "gh:a/b#" });
    expectInvalid(store, { kind: "block", target: { capability: "gh:nope/nope#" } }, /no capability "gh:nope\/nope#"/);
    expect(store.add({ kind: "block", target: { capability: "gh:a/b#" } }).preference.id).toBe("p-001");
  });

  it("rejects the project scope outside a project and a project that is not the working one", () => {
    expectInvalid(createPreferenceStore({ dataDir }), { ...boostOwned, scope: "project" }, /needs a project/);
    expectInvalid(createPreferenceStore({ dataDir, project: null }), { ...boostOwned, scope: "project:github.com/o/x" }, /needs a project/);
    expectInvalid(createPreferenceStore({ dataDir, project }), { ...boostOwned, scope: "project:github.com/o/x" }, /not the working project/);
    expectInvalid(createPreferenceStore({ dataDir, project }), { ...boostOwned, scope: "planet" }, /Unknown scope/);
  });

  it("rejects the session scope where there is no session", () => {
    expectInvalid(createPreferenceStore({ dataDir }), { ...boostOwned, scope: "session" }, /no session/);
  });
});

describe("remove and audit (FR-012)", () => {
  it("removes by id, rewrites the file, and audits both changes", () => {
    const store = createPreferenceStore({ dataDir });
    store.add({ ...boostOwned, created_by: "claude-code" });
    store.add({ kind: "block", target: { capability: "gh:a/b#" } });
    expect(store.remove("p-001").kind).toBe("boost");
    expect(readFileSync(globalFile(), "utf8")).not.toContain('id = "p-001"');
    expect(createPreferenceStore({ dataDir }).list().map((p) => p.id)).toEqual(["p-002"]);
    expect(auditLines().map((line) => [line.action, line.details.id])).toEqual([
      ["preferences.add", "p-001"],
      ["preferences.add", "p-002"],
      ["preferences.remove", "p-001"],
    ]);
  });

  it("an unknown id is preference_invalid", () => {
    expect(failure(() => createPreferenceStore({ dataDir }).remove("p-009")).code).toBe("preference_invalid");
    expect(failure(() => createPreferenceStore({ dataDir }).explain("p-009")).code).toBe("preference_invalid");
  });

  it("refused additions are not audited", () => {
    const store = createPreferenceStore({ dataDir });
    failure(() => store.add({ kind: "teleport" } as unknown as NewPreference));
    expect(auditLines()).toEqual([]);
  });

  it("a session preference is removed from memory and audited", () => {
    const store = createPreferenceStore({ dataDir, session: true });
    store.add({ ...boostOwned, scope: "session" });
    store.remove("p-001");
    expect(store.list()).toEqual([]);
    expect(auditLines().map((l) => l.action)).toEqual(["preferences.add", "preferences.remove"]);
  });
});
