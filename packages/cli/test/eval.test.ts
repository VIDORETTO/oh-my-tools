import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "../src/run.ts";
import { loadFictionalCatalog } from "../../core/test/fixtures/catalog-fictional/load.ts";

const EXAMPLE = join(import.meta.dirname, "../../../eval/golden.example.toml");
let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-cli-eval-"));
  loadFictionalCatalog(join(dataDir, "index.db"));
});
afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

async function omt(...argv: string[]) {
  let out = "";
  let err = "";
  const io = { stdout: { write: (c: string) => ((out += c), true) }, stderr: { write: (c: string) => ((err += c), true) } };
  const code = await run(argv, io, { env: { OMT_DATA_DIR: dataDir } });
  return { code, out, err };
}

/** 4 queries; the last expects a capability the catalog does not have, so Recall@5 = 0.75. */
function failingGolden(): string {
  const file = join(dataDir, "golden.toml");
  writeFileSync(
    file,
    `[[query]]\ntext = "extract tables from PDF invoices"\nlang = "en"\nexpect = ["gh:ana/toolkit#tools/pdf-extract"]\n
[[query]]\ntext = "generate strong passwords offline"\nlang = "en"\nexpect = ["gh:ana/toolkit#tools/passgen"]\n
[[query]]\ntext = "pomodoro timer"\nlang = "en"\nexpect = ["gh:ana/toolkit#tools/pomodoro"]\n
[[query]]\ntext = "generate strong passwords"\nlang = "en"\nexpect = ["gh:nobody/missing#"]\n`,
  );
  return file;
}

describe("omt eval", () => {
  it("prints the metrics for the example golden set and exits 0", async () => {
    const { code, out } = await omt("eval", "--golden", EXAMPLE);
    expect(code).toBe(0);
    expect(out).toContain("Recall@5");
    expect(out).toContain("MRR");
    expect(out).toContain("Silence precision");
  });

  it("AC-040: --min-recall5 0.9 with Recall@5 0.75 exits 1, highlights the metric and lists the failure", async () => {
    const { code, out } = await omt("eval", "--golden", failingGolden(), "--min-recall5", "0.9");
    expect(code).toBe(1);
    expect(out).toMatch(/Recall@5\s+0\.75\s+<-- BELOW MINIMUM 0\.9/);
    expect(out).toContain("gh:nobody/missing#");
    expect(out).toContain("FAILED");
  });

  it("the same run without minimums exits 0", async () => {
    expect((await omt("eval", "--golden", failingGolden())).code).toBe(0);
  });

  it("--json prints the structured result, with breaches and the same exit code", async () => {
    const { code, out } = await omt("eval", "--golden", failingGolden(), "--min-recall5", "0.9", "--json");
    expect(code).toBe(1);
    const result = JSON.parse(out);
    expect(result.recall5).toBe(0.75);
    expect(result.passed).toBe(false);
    expect(result.breaches).toEqual([{ metric: "recall5", value: 0.75, min: 0.9 }]);
    expect(result.failures[0]).toMatchObject({ expected: ["gh:nobody/missing#"], reason: "missed" });
  });

  it("a bad minimum is a usage error (exit 2)", async () => {
    const { code, err } = await omt("eval", "--golden", EXAMPLE, "--min-mrr", "2");
    expect(code).toBe(2);
    expect(err).toContain("--min-mrr");
  });

  it("an invalid golden set is reported as golden_invalid (exit 1)", async () => {
    const file = join(dataDir, "bad.toml");
    writeFileSync(file, "[[query]]\ntext = \"x\"\n");
    const { code, err } = await omt("eval", "--golden", file);
    expect(code).toBe(1);
    expect(err).toContain("bad.toml");
  });

  describe("AC-041: a malformed golden set never yields metrics", () => {
    /** A valid first query followed by a malformed one (expect is not a list), so partial metrics would be computable. */
    function malformedGolden(): string {
      const file = join(dataDir, "malformed.toml");
      writeFileSync(
        file,
        `[[query]]\ntext = "pomodoro timer"\nlang = "en"\nexpect = ["gh:ana/toolkit#tools/pomodoro"]\n\n[[query]]\ntext = "second"\nlang = "en"\nexpect = "not-a-list"\n`,
      );
      return file;
    }

    it("text mode: golden_invalid, exit 1, names file, line and field, prints no metrics", async () => {
      const { code, out, err } = await omt("eval", "--golden", malformedGolden(), "--min-recall5", "0.5");
      expect(code).toBe(1);
      expect(err).toContain("malformed.toml:");
      expect(err).toMatch(/malformed\.toml:\d+/);
      expect(err).toContain("expect");
      expect(out).toBe("");
      expect(out + err).not.toMatch(/Recall@5|MRR|Silence precision/);
    });

    it("--json: error payload with code golden_invalid and no metrics JSON", async () => {
      const { code, out, err } = await omt("eval", "--golden", malformedGolden(), "--json");
      expect(code).toBe(1);
      const text = out + err;
      expect(text).toContain("golden_invalid");
      expect(text).not.toMatch(/recall5|"mrr"|silence/);
      expect(text).not.toContain('"passed"');
    });
  });
});
