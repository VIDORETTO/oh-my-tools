import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FindResultSchema } from "@oh-my-tools/core";
import { run, type CliIo } from "../src/run.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-find-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dataDir, { recursive: true, force: true });
});

function captureIo(): CliIo & { out: () => string; err: () => string } {
  let out = "";
  let err = "";
  return {
    stdout: { write: (chunk: string) => ((out += chunk), true) },
    stderr: { write: (chunk: string) => ((err += chunk), true) },
    out: () => out,
    err: () => err,
  };
}

async function omt(...argv: string[]) {
  const io = captureIo();
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out: io.out(), err: io.err() };
}

describe("omt find", () => {
  it("AC-019: --json --limit 3 prints valid JSON in the exported schema, at most 3 items with the documented fields", async () => {
    const { code, out } = await omt("find", "pdf", "--json", "--limit", "3");
    expect(code).toBe(0);
    const result = FindResultSchema.parse(JSON.parse(out));
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.length).toBeLessThanOrEqual(3);
    for (const item of result.items) {
      for (const field of ["id", "name", "kind", "origin", "summary", "score", "why"]) expect(item).toHaveProperty(field);
    }
  });

  it("AC-016: nothing relevant → empty list, exit code 0 and a message", async () => {
    const text = await omt("find", "receita de bolo de cenoura");
    expect(text.code).toBe(0);
    expect(text.out).toBe("Nothing relevant found.\n");

    const json = await omt("find", "receita de bolo de cenoura", "--json");
    expect(json.code).toBe(0);
    expect(FindResultSchema.parse(JSON.parse(json.out)).items).toEqual([]);
  });

  it("AC-012 / AC-037: text output shows origin, flags and why for each item", async () => {
    const { code, out } = await omt("find", "format json");
    expect(code).toBe(0);
    expect(out).toContain("1. jsonfmt  [starred]  gh:alice/jsonfmt#");
    expect(out).toContain("2. jsonfmt  [starred, suspicious]  gh:mallory/jsonfmt#");
    expect(out).toContain("why: name: json; summary: format, json");
    expect(out).toContain("flag: suspicious (x0.5)");
  });

  it("AC-015: works with the network unavailable", async () => {
    const online = await omt("find", "extract tables from PDF invoices", "--json");
    vi.stubGlobal("fetch", () => {
      throw new Error("network down");
    });
    const offline = await omt("find", "extract tables from PDF invoices", "--json");
    expect(offline).toEqual(online);
  });

  it.each([
    [["find", "   "]],
    [["find", "pdf", "--limit", "0"]],
    [["find", "pdf", "--limit", "51"]],
    [["find", "pdf", "--limit", "abc"]],
  ])("rejects invalid input %j with exit code 2", async (argv) => {
    const { code, err } = await omt(...argv);
    expect(code).toBe(2);
    expect(err).toMatch(/^error: /);
  });
});
