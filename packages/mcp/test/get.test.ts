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

async function cliShow(id: string): Promise<unknown> {
  let out = "";
  const code = await run(["show", id, "--usage", "--json"], { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: () => true } }, { env: { OMT_DATA_DIR: session.dataDir } });
  expect(code).toBe(0);
  return JSON.parse(out);
}

async function firstId(): Promise<string> {
  const found = await session.client.callTool({ name: "find_capabilities", arguments: { goal: "extract tables from PDF invoices" } });
  return (found.structuredContent as { items: { id: string }[] }).items[0]!.id;
}

describe("get_capability", () => {
  it("AC-003: level usage is deep-equal to `omt show <id> --usage --json`", async () => {
    const id = await firstId();
    const result = await session.client.callTool({ name: "get_capability", arguments: { id, level: "usage" } });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual(await cliShow(id));
  });

  it("defaults to summary level", async () => {
    const id = await firstId();
    const result = await session.client.callTool({ name: "get_capability", arguments: { id } });
    expect((result.structuredContent as { level: string }).level).toBe("summary");
  });

  it("AC-003: unknown id is a tool error capability_not_found with suggestions, and the server stays alive", async () => {
    const id = await firstId();
    const result = await session.client.callTool({ name: "get_capability", arguments: { id: `${id}x` } });
    expect(result.isError).toBe(true);
    const error = (result.structuredContent as { error: { code: string; suggestions: string[] } }).error;
    expect(error.code).toBe("capability_not_found");
    expect(error.suggestions).toContain(id);
    const again = await session.client.callTool({ name: "get_capability", arguments: { id } });
    expect(again.isError).not.toBe(true);
  });
});
