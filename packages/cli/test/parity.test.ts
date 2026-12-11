import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalog } from "@oh-my-tools/core";
import { run, type CliIo } from "../src/run.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-parity-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});

afterEach(() => {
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

// Portuguese and English goals over the fictional catalog; the last one has no relevant capability.
const QUERIES = [
  "extract tables from PDF invoices",
  "merge pdf files",
  "format json",
  "pdf",
  "pdf tables",
  "asciicast",
  "EXTRACAO de tabelas",
  "juntar arquivos pdf",
  "formatar json",
  "receita de bolo de cenoura",
];

describe("AC-042: library and `omt find --json` return the same result", () => {
  it.each(QUERIES)("find %j: CLI JSON deep-equals the library result", async (goal) => {
    const io = captureIo();
    const code = await run(["find", goal, "--json", "--limit", "5"], io, { env: { OMT_DATA_DIR: dataDir } });
    expect(code).toBe(0);
    expect(io.err()).toBe("");

    const cli: unknown = JSON.parse(io.out());
    const library: unknown = JSON.parse(JSON.stringify(await createCatalog({ dataDir }).find({ goal, limit: 5 })));
    expect(cli).toEqual(library);
  });

  it("the set covers at least one query with results and one expected to find nothing", async () => {
    const catalog = createCatalog({ dataDir });
    const sizes = await Promise.all(QUERIES.map(async (goal) => (await catalog.find({ goal, limit: 5 })).items.length));
    expect(sizes.some((size) => size > 0)).toBe(true);
    expect(sizes.some((size) => size === 0)).toBe(true);
  });
});
