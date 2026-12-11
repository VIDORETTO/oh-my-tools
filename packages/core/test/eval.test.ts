import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalog, loadGolden, parseGolden, runEval, type Catalog, type EvalTarget, type FindItem } from "@oh-my-tools/core";
import { loadFictionalCatalog } from "./fixtures/catalog-fictional/load.ts";

const item = (id: string): FindItem => ({ id, name: id, kind: "tool", origin: "toolkit", summary: "", score: 1, why: [], flags: [] });

/** Answers each query with a fixed ranking, so the expected numbers are counted by hand. */
function stub(answers: Record<string, string[]>): EvalTarget {
  return { find: async ({ goal }) => ({ mode: "lexical", items: (answers[goal] ?? []).map(item) }) };
}

const golden = (queries: Array<{ text: string; expect: string[] }>) =>
  parseGolden(queries.map((q) => `[[query]]\ntext = ${JSON.stringify(q.text)}\nlang = "en"\nexpect = ${JSON.stringify(q.expect)}\n`).join("\n"));

describe("runEval — metrics by hand (AC-039)", () => {
  const set = golden([
    { text: "a", expect: ["gh:o/a#"] },
    { text: "b", expect: ["gh:o/b#"] },
    { text: "c", expect: ["gh:o/c#"] },
    { text: "d", expect: [] },
  ]);
  const answers = {
    a: ["gh:o/a#", "gh:o/x#"],
    b: ["gh:o/b#"],
    c: ["gh:o/x#", "gh:o/y#", "gh:o/c#"],
    d: [],
  };

  it("2 hits at rank 1, 1 at rank 3, 1 silent none → Recall@5 1.00, MRR (1+1+1/3)/3, silence 1.00, no failures", async () => {
    const result = await runEval(stub(answers), set);
    expect(result.recall5).toBe(1);
    expect(result.mrr).toBeCloseTo((1 + 1 + 1 / 3) / 3, 10);
    expect(result.mrr!.toFixed(2)).toBe("0.78");
    expect(result.silence).toBe(1);
    expect(result.failures).toEqual([]);
    expect(result.counts).toEqual({ total: 4, expected: 3, none: 1 });
    expect(result.passed).toBe(true);
  });

  it("an expected id outside the top 5 is a failure with expected and the 5 obtained; MRR still counts its rank", async () => {
    const six = ["gh:o/1#", "gh:o/2#", "gh:o/3#", "gh:o/4#", "gh:o/5#", "gh:o/a#"];
    const result = await runEval(stub({ ...answers, a: six }), set);
    expect(result.recall5).toBeCloseTo(2 / 3, 10);
    expect(result.mrr).toBeCloseTo((1 / 6 + 1 + 1 / 3) / 3, 10);
    expect(result.failures).toEqual([{ text: "a", lang: "en", expected: ["gh:o/a#"], got: six.slice(0, 5), reason: "missed" }]);
  });

  it("an expected id never returned ranks 0 in MRR and fails", async () => {
    const result = await runEval(stub({ ...answers, b: [] }), set);
    expect(result.recall5).toBeCloseTo(2 / 3, 10);
    expect(result.mrr).toBeCloseTo((1 + 0 + 1 / 3) / 3, 10);
    expect(result.failures.map((f) => f.text)).toEqual(["b"]);
  });

  it("a none query that got results is not silent and is listed; only none queries feed silence", async () => {
    const result = await runEval(stub({ ...answers, d: ["gh:o/z#"] }), set);
    expect(result.silence).toBe(0);
    expect(result.recall5).toBe(1);
    expect(result.failures).toEqual([{ text: "d", lang: "en", expected: [], got: ["gh:o/z#"], reason: "not_silent" }]);
  });

  it("any of several expected ids counts, at the best rank", async () => {
    const result = await runEval(stub({ q: ["gh:o/x#", "gh:o/2#", "gh:o/1#"] }), golden([{ text: "q", expect: ["gh:o/1#", "gh:o/2#"] }]));
    expect(result.mrr).toBe(1 / 2);
  });
});

describe("runEval — thresholds (AC-040)", () => {
  const set = golden([
    { text: "a", expect: ["gh:o/a#"] },
    { text: "b", expect: ["gh:o/b#"] },
    { text: "c", expect: ["gh:o/c#"] },
    { text: "d", expect: ["gh:o/d#"] },
  ]);
  const target = stub({ a: ["gh:o/a#"], b: ["gh:o/b#"], c: ["gh:o/c#"], d: [] });

  it("Recall@5 0.75 under a 0.9 minimum fails and names the metric", async () => {
    const result = await runEval(target, set, { recall5: 0.9 });
    expect(result.recall5).toBe(0.75);
    expect(result.passed).toBe(false);
    expect(result.breaches).toEqual([{ metric: "recall5", value: 0.75, min: 0.9 }]);
  });

  it("meeting the minimum exactly passes; metrics without a minimum are not checked", async () => {
    expect((await runEval(target, set, { recall5: 0.75 })).passed).toBe(true);
    expect((await runEval(target, set, { silence: 0.9 })).breaches).toEqual([{ metric: "silence", value: null, min: 0.9 }]);
    expect((await runEval(target, set)).passed).toBe(true);
  });

  it("a minimum outside 0-1 is invalid_input", async () => {
    await expect(runEval(target, set, { mrr: 1.5 })).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("eval/golden.example.toml on the fictional catalog (CI gate)", () => {
  let dataDir: string;
  let catalog: Catalog;
  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "omt-eval-"));
    loadFictionalCatalog(join(dataDir, "index.db"));
    catalog = createCatalog({ dataDir });
  });
  afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

  it("meets the MVP targets (Recall@5 ≥ 0.80, MRR ≥ 0.60, silence ≥ 0.90) with no failures", async () => {
    const result = await runEval(catalog, loadGolden(join(import.meta.dirname, "../../../eval/golden.example.toml")), { recall5: 0.8, mrr: 0.6, silence: 0.9 });
    expect(result.failures).toEqual([]);
    expect(result.passed).toBe(true);
  });
});
