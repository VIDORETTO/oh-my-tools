import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, type CatalogStatus } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";
import { run, type CliIo } from "../src/run.ts";

vi.setConfig({ testTimeout: 30_000 });

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-status-"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

async function omt(...argv: string[]) {
  let out = "";
  let err = "";
  const io: CliIo = {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
  };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out, err };
}

async function syncFake(): Promise<FakeGitHub> {
  const fake = new FakeGitHub("ana");
  fake.addRepo("ana/cli-a", { description: "A CLI to convert files." });
  fake.star("bob/lib-x", { description: "A parsing library." });
  const source = createGitHubSource(createGitHubClient({ token: "test-token", fetch: fake.fetch }));
  await createCatalog({ dataDir, sources: [source] }).sync();
  return fake;
}

describe("omt status", () => {
  it("AC-031: --json gives lastSync, pending, errors, rate.remaining and counts by origin and tier", async () => {
    const fake = await syncFake();

    const { code, out } = await omt("status", "--json");

    expect(code).toBe(0);
    const status = JSON.parse(out) as CatalogStatus;
    expect(typeof status.lastSync).toBe("string");
    expect(status.pending).toEqual([]);
    expect(status.errors).toEqual([]);
    expect(status.rate.remaining).toBe(5000 - fake.cost);
    expect(status.counts.byOrigin).toMatchObject({ owned: 1, starred: 1 });
    expect(status.counts.byTier).toEqual({ T1: 2 });
  });

  it("AC-031: the text output carries the same information", async () => {
    const fake = await syncFake();

    const { code, out } = await omt("status");

    expect(code).toBe(0);
    expect(out).toMatch(/^Last sync: \d{4}-\d\d-\d\dT/m);
    expect(out).toContain("Pending: nothing.");
    expect(out).toContain(`GitHub quota: ${5000 - fake.cost} of 5000 left`);
    expect(out).toContain("Capabilities: 2 active (owned 1, starred 1); tiers: T1 2; gone: 0.");
    expect(out).toContain("Recent errors: none.");
  });

  it("AC-031: works before the first sync, in text and JSON", async () => {
    const text = await omt("status");
    expect(text.code).toBe(0);
    expect(text.out).toContain("No sync yet. Run `omt sync`");

    const json = await omt("status", "--json");
    expect(json.code).toBe(0);
    expect(JSON.parse(json.out)).toMatchObject({ lastSync: null, pending: ["initial sync"] });
  });
});
