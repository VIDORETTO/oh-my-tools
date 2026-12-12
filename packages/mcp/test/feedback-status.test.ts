import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "../../cli/src/run.ts";
import type { BackgroundSync, SyncStart } from "../src/index.ts";
import { openSession, type Session } from "./harness.ts";

let session: Session;
let starts: string[];
let answer: SyncStart;
beforeEach(async () => {
  starts = [];
  answer = "started";
  const sync: BackgroundSync = { start: (reason) => (starts.push(reason), answer), startIfStale: () => "fresh" };
  session = await openSession({ sync, clientName: "claude-code" });
});
afterEach(async () => {
  await session.close();
});

const structured = (result: { structuredContent?: unknown }) => result.structuredContent as Record<string, any>;
const find = (goal = "pdf") => session.client.callTool({ name: "find_capabilities", arguments: { goal, limit: 3 } });

describe("suggested events and record_feedback", () => {
  it("AC-013: find with 3 results records one suggested event per item with the harness", async () => {
    const items = structured(await find()).items as { id: string }[];
    expect(items.length).toBeGreaterThanOrEqual(3);
    const events = session.feedback.listEvents({ type: "suggested" });
    expect(events.map((event) => event.capabilityId).sort()).toEqual(items.map((item) => item.id).sort());
    expect(events.every((event) => event.harness === "claude-code")).toBe(true);
  });

  it("an empty result records no event", async () => {
    await find("receita de bolo de cenoura");
    expect(session.feedback.listEvents()).toEqual([]);
  });

  it("AC-013: record_feedback rejected with a reason records the event", async () => {
    const id = (structured(await find()).items as { id: string }[])[0]!.id;
    const result = await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: id, outcome: "rejected", reason: "too heavy for this task" } });
    expect(result.isError).not.toBe(true);
    const rejected = session.feedback.listEvents({ type: "rejected" });
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ capabilityId: id, reason: "too heavy for this task", harness: "claude-code" });
  });

  it("record_feedback accepted, and note adds an intent note with an audit line", async () => {
    const id = (structured(await find()).items as { id: string }[])[0]!.id;
    await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: id, outcome: "accepted" } });
    expect(session.feedback.listEvents({ type: "accepted" })).toHaveLength(1);
    const note = await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: id, outcome: "note", text: "good for scanned invoices" } });
    expect(note.isError).not.toBe(true);
    expect(session.feedback.listNotes(id).map((n) => n.text)).toEqual(["good for scanned invoices"]);
    expect(readFileSync(join(session.dataDir, "logs", "audit.jsonl"), "utf8")).toContain('"action":"note"');
  });

  it("a note without text, and an unknown id, are tool errors", async () => {
    const id = (structured(await find()).items as { id: string }[])[0]!.id;
    expect((await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: id, outcome: "note" } })).isError).toBe(true);
    const unknown = await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: `${id}x`, outcome: "accepted" } });
    expect(unknown.isError).toBe(true);
    expect(structured(unknown).error.code).toBe("capability_not_found");
  });
});

describe("catalog_status", () => {
  it("AC-015: status is deep-equal to `omt status --json`", async () => {
    let out = "";
    await run(["status", "--json"], { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: () => true } }, { env: { OMT_DATA_DIR: session.dataDir } });
    const result = await session.client.callTool({ name: "catalog_status", arguments: { action: "status" } });
    expect(result.structuredContent).toEqual(JSON.parse(out));
  });

  it("AC-017: sync answers started or already running without waiting", async () => {
    expect(structured(await session.client.callTool({ name: "catalog_status", arguments: { action: "sync" } })).sync).toBe("started");
    answer = "already running";
    expect(structured(await session.client.callTool({ name: "catalog_status", arguments: { action: "sync" } })).sync).toBe("already running");
    expect(starts).toEqual(["requested", "requested"]);
  });

  it("AC-015: profile lists sources, counts, preferences and notes, each with its origin", async () => {
    const id = (structured(await find()).items as { id: string }[])[0]!.id;
    await session.client.callTool({ name: "record_feedback", arguments: { capabilityId: id, outcome: "note", text: "my note" } });
    await session.client.callTool({ name: "manage_preferences", arguments: { action: "add", kind: "boost", target: { origin: ["owned"] } } });
    const profile = structured(await session.client.callTool({ name: "catalog_status", arguments: { action: "profile" } }));
    expect(profile.sources.map((s: { key: string }) => s.key).sort()).toEqual(["owned", "starred"]);
    expect(profile.sources.every((s: { origin: string }) => s.origin !== "")).toBe(true);
    expect(profile.counts.active).toBeGreaterThan(0);
    expect(profile.preferences).toHaveLength(1);
    expect(profile.preferences[0].origin).toMatch(/global/);
    expect(profile.notes).toHaveLength(1);
    expect(profile.notes[0]).toMatchObject({ capabilityId: id, text: "my note" });
    expect(profile.notes[0].origin).not.toBe("");
  });
});

describe("harness id normalization (FD-002)", () => {
  it.each([
    ["claude-code", "claude-code"],
    ["Claude Code", "claude-code"],
    ["codex-mcp-client", "codex"],
    ["opencode", "opencode"],
    ["pi-coding-agent", "pi"],
    ["oh-my-pi", "oh-my-pi"],
    ["Some Odd/Client!", "some-odd-client"],
  ])("%s -> %s", async (name, expected) => {
    const other = await openSession({ clientName: name });
    try {
      await other.client.callTool({ name: "find_capabilities", arguments: { goal: "pdf", limit: 1 } });
      expect(other.feedback.listEvents({ type: "suggested" })[0]?.harness).toBe(expected);
    } finally {
      await other.close();
    }
  });
});
