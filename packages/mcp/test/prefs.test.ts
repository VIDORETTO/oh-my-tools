import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "../../cli/src/run.ts";
import { openSession, type Session } from "./harness.ts";

let session: Session;
beforeEach(async () => {
  session = await openSession();
});
afterEach(async () => {
  await session.close();
});

const call = (args: Record<string, unknown>) => session.client.callTool({ name: "manage_preferences", arguments: args });
const structured = (result: { structuredContent?: unknown }) => result.structuredContent as Record<string, any>;

async function cli(...argv: string[]): Promise<unknown> {
  let out = "";
  await run(argv, { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: () => true } }, { env: { OMT_DATA_DIR: session.dataDir } });
  return JSON.parse(out);
}

describe("manage_preferences", () => {
  it("AC-010: list is deep-equal to `omt prefs list --json`", async () => {
    expect(structured(await call({ action: "list" })).preferences).toEqual([]);
    const added = await call({ action: "add", kind: "boost", target: { origin: ["owned"] }, statement: "prefer my own" });
    expect(added.isError).not.toBe(true);
    const listed = structured(await call({ action: "list" })).preferences;
    expect(listed).toHaveLength(1);
    expect(listed).toEqual(await cli("prefs", "list", "--json"));
  });

  it("add validates: an unknown capability in a block is a tool error with suggestions; the server lives on", async () => {
    const found = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    const id = (found.structuredContent as { items: { id: string }[] }).items[0]!.id;
    const bad = await call({ action: "add", kind: "block", target: { capability: [`${id}x`] } });
    expect(bad.isError).toBe(true);
    expect(structured(bad).error.code).toBe("preference_invalid");
    const good = await call({ action: "add", kind: "block", target: { capability: [id] } });
    expect(good.isError).not.toBe(true);
    // A block takes effect on find right away.
    const again = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    expect((again.structuredContent as { items: { id: string }[] }).items.map((item) => item.id)).not.toContain(id);
  });

  it("a conflict in the same scope is a tool error preference_conflict", async () => {
    await call({ action: "add", kind: "rule", effect: "only", target: { origin: ["owned"] } });
    const clash = await call({ action: "add", kind: "rule", effect: "exclude", target: { origin: ["owned"] } });
    expect(clash.isError).toBe(true);
    expect(structured(clash).error.code).toBe("preference_conflict");
  });

  it("AC-008: a session preference lives in the process and is gone after a restart", async () => {
    const added = await call({ action: "add", kind: "proactivity", level: "off", scope: "session" });
    expect(added.isError).not.toBe(true);
    expect(structured(await call({ action: "list", scope: "session" })).preferences).toHaveLength(1);
    const restarted = await openSession({ dataDir: session.dataDir });
    try {
      const listed = await restarted.client.callTool({ name: "manage_preferences", arguments: { action: "list" } });
      expect(structured(listed).preferences).toEqual([]);
    } finally {
      await restarted.close();
    }
  });

  it("remove and explain work by id", async () => {
    const id = structured(await call({ action: "add", kind: "boost", target: { topic: ["pdf"] } })).preference.id as string;
    expect(structured(await call({ action: "explain", id })).explanations[0].preference.id).toBe(id);
    expect(structured(await call({ action: "remove", id })).removed.id).toBe(id);
    expect(structured(await call({ action: "list" })).preferences).toEqual([]);
    expect((await call({ action: "remove", id })).isError).toBe(true);
  });

  it("sources: turns a source off and on in plain words, hiding it from find at once, and audits", async () => {
    const off = structured(await call({ action: "sources", disable: ["starred", "owned"] }));
    expect(off.sources.every((source: { enabled: boolean }) => !source.enabled)).toBe(true);
    const hiddenFind = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
    expect((hiddenFind.structuredContent as { items: { origin: string }[] }).items.every((item) => item.origin === "toolkit" || item.origin === "external")).toBe(true);
    const on = structured(await call({ action: "sources", enable: ["starred", "owned"] }));
    expect(on.sources.every((source: { enabled: boolean }) => source.enabled)).toBe(true);
    expect(readFileSync(join(session.dataDir, "logs", "audit.jsonl"), "utf8")).toContain("config.sources");
  });

  it("sources: an unknown source is a tool error", async () => {
    const bad = await call({ action: "sources", disable: ["gitlab"] });
    expect(bad.isError).toBe(true);
  });

  it("resource omt://preferences lists the preferences in effect", async () => {
    await call({ action: "add", kind: "boost", target: { origin: ["owned"] } });
    const read = await session.client.readResource({ uri: "omt://preferences" });
    const body = JSON.parse((read.contents[0] as { text: string }).text) as { preferences: unknown[] };
    expect(body.preferences).toHaveLength(1);
  });
});
