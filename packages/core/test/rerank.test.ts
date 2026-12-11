import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalog, createPreferenceStore, isOmtError, type Catalog, type FindItem, type PreferenceStore, type Project } from "@oh-my-tools/core";
import { Store } from "../src/store/store.ts";
import { search } from "../src/index/search.ts";
import { loadCatalogWithPdfTools, PDF_MERGE_ID, PDF_TOOLS_ID } from "./fixtures/pdf-tools.ts";

let dir: string;
let dataDir: string;
let catalog: Catalog;
let prefs: PreferenceStore;
let project: Project;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "omt-rerank-"));
  dataDir = join(dir, "data");
  loadCatalogWithPdfTools(join(dataDir, "index.db"));
  mkdirSync(join(dir, "app"));
  project = { id: "github.com/empresa/app", root: join(dir, "app") };
  prefs = createPreferenceStore({ dataDir, project, session: true });
  catalog = createCatalog({ dataDir, embedder: null, preferences: prefs });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const ids = (items: FindItem[]) => items.map((item) => item.id);
const GOALS = ["merge pdf", "pdf", "extract tables from PDF invoices", "format json", "receita de bolo de cenoura"];

/** The F1 result: the search function itself, with no preference code in the way. */
function plain(goal: string, limit?: number) {
  const store = Store.open(join(dataDir, "index.db"), { create: false });
  try {
    return search(store.db, limit === undefined ? { goal } : { goal, limit });
  } finally {
    store.close();
  }
}

describe("OT-003: without preferences the result is the F1 result", () => {
  it.each(GOALS)("find %j equals the plain search", async (goal) => {
    expect(await catalog.find({ goal })).toEqual(plain(goal));
    expect(await catalog.find({ goal, limit: 2 })).toEqual(plain(goal, 2));
  });

  it("a preferences-only `proactivity` changes nothing either", async () => {
    prefs.add({ kind: "proactivity", level: "proactive" });
    for (const goal of GOALS) expect(await catalog.find({ goal })).toEqual(plain(goal));
  });

  it("a catalog that reads the files itself (no store passed) also returns the plain result", async () => {
    const own = createCatalog({ dataDir, embedder: null });
    for (const goal of GOALS) expect(await own.find({ goal })).toEqual(plain(goal));
  });
});

describe("AC-006: boost", () => {
  it("moves the owned pdf-tools ahead of the starred pdf-merge and cites the preference id", async () => {
    const before = await catalog.find({ goal: "merge pdf" });
    expect(ids(before.items).slice(0, 2)).toEqual([PDF_MERGE_ID, PDF_TOOLS_ID]);

    const { preference } = prefs.add({ kind: "boost", target: { origin: "owned", topic: "pdf" }, statement: "Prefiro meus repositórios de PDF" });
    const after = await catalog.find({ goal: "merge pdf" });
    expect(ids(after.items).slice(0, 2)).toEqual([PDF_TOOLS_ID, PDF_MERGE_ID]);

    const boosted = after.items[0]!;
    const original = before.items.find((item) => item.id === PDF_TOOLS_ID)!;
    expect(boosted.score).toBeCloseTo(original.score * 1.3, 2);
    expect(boosted.why).toEqual([...original.why, `pref:${preference.id} boost x1.3: origin=owned, topic=pdf`]);
    // What did not match is untouched, including its why.
    expect(after.items[1]).toEqual(before.items[0]);
  });

  it("needs every field of the target: topic=pdf alone leaves the toolkit item and the star in order, origin=owned+topic=json matches nothing", async () => {
    prefs.add({ kind: "boost", target: { origin: "owned", topic: "json" } });
    expect(await catalog.find({ goal: "merge pdf" })).toEqual(plain("merge pdf"));
  });

  it("matches owner and several values of one field", async () => {
    prefs.add({ kind: "boost", target: { owner: "ANA", origin: ["owned", "toolkit"] } });
    const after = await catalog.find({ goal: "merge pdf" });
    expect(ids(after.items)[0]).toBe(PDF_TOOLS_ID);
    for (const item of after.items.filter((i) => i.origin === "starred")) expect(item.why.some((line) => line.startsWith("pref:"))).toBe(false);
  });

  it("is limited: two boosts together never multiply a score by more than 1.5", async () => {
    const before = await catalog.find({ goal: "merge pdf" });
    prefs.add({ kind: "boost", target: { origin: "owned" }, weight: 1.5 });
    prefs.add({ kind: "boost", target: { topic: "pdf" }, weight: 1.5 });
    const after = await catalog.find({ goal: "merge pdf" });
    const a = after.items.find((i) => i.id === PDF_TOOLS_ID)!;
    const b = before.items.find((i) => i.id === PDF_TOOLS_ID)!;
    expect(a.score).toBeCloseTo(b.score * 1.5, 2);
    expect(a.why.filter((line) => line.startsWith("pref:"))).toHaveLength(2);
  });

  it("a boost below 1 demotes", async () => {
    prefs.add({ kind: "boost", target: { origin: "starred" }, weight: 0.5 });
    const after = await catalog.find({ goal: "merge pdf" });
    expect(ids(after.items)[0]).toBe(PDF_TOOLS_ID);
  });
});

describe("AC-007: block and rule", () => {
  it("a global block removes the capability from every search that returned it", async () => {
    prefs.add({ kind: "block", target: { capability: PDF_MERGE_ID } });
    for (const goal of ["merge pdf", "pdf", "pdf merge files"]) {
      expect(ids((await catalog.find({ goal })).items)).not.toContain(PDF_MERGE_ID);
    }
    // The rest of the list is the F1 order, still there.
    expect(ids((await catalog.find({ goal: "merge pdf" })).items)).toEqual(ids(plain("merge pdf").items).filter((id) => id !== PDF_MERGE_ID));
  });

  it("the limit counts what is left after the filters", async () => {
    prefs.add({ kind: "block", target: { capability: PDF_MERGE_ID } });
    const result = await catalog.find({ goal: "merge pdf", limit: 1 });
    expect(ids(result.items)).toEqual([ids(plain("merge pdf").items)[1]]);
  });

  it("a project `only owned` rule applies in that project and nowhere else", async () => {
    prefs.add({ kind: "rule", effect: "only", scope: "project", target: { origin: "owned" } });
    const inProject = await catalog.find({ goal: "merge pdf" }, { project });
    expect(inProject.items.length).toBeGreaterThan(0);
    expect(new Set(inProject.items.map((item) => item.origin))).toEqual(new Set(["owned"]));
    expect(inProject.items[0]!.why.some((line) => /^pref:p-001 rule only: origin=owned$/.test(line))).toBe(true);

    expect(await catalog.find({ goal: "merge pdf" }, { project: { id: "github.com/o/other", root: join(dir, "other") } })).toEqual(plain("merge pdf"));
    expect(await catalog.find({ goal: "merge pdf" }, { project: null })).toEqual(plain("merge pdf"));
    expect(await catalog.find({ goal: "merge pdf" })).toEqual(await catalog.find({ goal: "merge pdf" }, { project }));
  });

  it("a catalog without an injected store reads the project's file itself", async () => {
    prefs.add({ kind: "rule", effect: "only", scope: "project", target: { origin: "owned" } });
    const own = createCatalog({ dataDir, embedder: null });
    expect(new Set((await own.find({ goal: "merge pdf" }, { project })).items.map((i) => i.origin))).toEqual(new Set(["owned"]));
    expect(await own.find({ goal: "merge pdf" })).toEqual(plain("merge pdf"));
  });

  it("an `exclude` rule drops by topic and by owner", async () => {
    prefs.add({ kind: "rule", effect: "exclude", target: { topic: "pdf" } });
    const result = await catalog.find({ goal: "merge pdf" });
    expect(ids(result.items)).not.toContain(PDF_TOOLS_ID);
    expect(ids(result.items)).not.toContain(PDF_MERGE_ID);
    prefs.add({ kind: "rule", effect: "exclude", target: { owner: "ana" } });
    expect(ids((await catalog.find({ goal: "pdf" })).items).filter((id) => id.startsWith("gh:ana/"))).toEqual([]);
  });

  it("a session block applies at once and goes away with the session", async () => {
    prefs.add({ kind: "block", scope: "session", target: { capability: PDF_MERGE_ID } });
    expect(ids((await catalog.find({ goal: "merge pdf" })).items)).not.toContain(PDF_MERGE_ID);
    const fresh = createPreferenceStore({ dataDir, session: true });
    expect(ids((await createCatalog({ dataDir, embedder: null, preferences: fresh }).find({ goal: "merge pdf" })).items)).toContain(PDF_MERGE_ID);
  });

  it("a more specific boost lifts a global exclude for the same target", async () => {
    prefs.add({ kind: "rule", effect: "exclude", target: { origin: "starred" } });
    expect((await catalog.find({ goal: "merge pdf" })).items.every((i) => i.origin !== "starred")).toBe(true);
    prefs.add({ kind: "boost", target: { origin: "starred" }, scope: "session" });
    expect(ids((await catalog.find({ goal: "merge pdf" })).items)).toContain(PDF_MERGE_ID);
  });
});

describe("errors", () => {
  it("a broken preferences file fails the search with preference_invalid", async () => {
    const own = createCatalog({ dataDir, embedder: null });
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(dataDir, "preferences.toml"), "version = 2\n");
    await expect(own.find({ goal: "pdf" })).rejects.toSatisfy((error) => isOmtError(error) && error.code === "preference_invalid");
  });
});
