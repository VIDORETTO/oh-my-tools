import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog, Store, type CreateCatalogOptions } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { FakeGitHub } from "../../source-github/test/fake-github.ts";

// The throttling plugin spaces GraphQL calls at least 1 s apart, the fake included.
vi.setConfig({ testTimeout: 30_000 });

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-sync-"));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

function catalogFor(fake: FakeGitHub, config?: CreateCatalogOptions["config"]) {
  const source = createGitHubSource(createGitHubClient({ token: "test-token", fetch: fake.fetch }));
  return createCatalog({ dataDir, sources: [source], ...(config ? { config } : {}) });
}

interface Row {
  id: string;
  origin: string;
  flags: string;
  tier: string;
  card: string;
}

function capabilities(): { id: string; origin: string; flags: string[]; tier: string; card: Record<string, unknown> }[] {
  const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
  try {
    const rows = db.prepare("SELECT id, origin, flags, tier, card FROM capabilities ORDER BY id, repo_node_id").all() as unknown as Row[];
    return rows.map((r) => ({ id: r.id, origin: r.origin, flags: JSON.parse(r.flags) as string[], tier: r.tier, card: JSON.parse(r.card) as Record<string, unknown> }));
  } finally {
    db.close();
  }
}

function anaAccount(): FakeGitHub {
  const fake = new FakeGitHub("ana");
  fake.addRepo("ana/cli-a", {
    description: "A CLI to convert files.",
    topics: ["cli", "convert"],
    languages: { TypeScript: 5000, Shell: 200 },
    readme: "# cli-a\n\n[![build](https://x/badge.svg)](https://x)\n\nConverts files between formats from the terminal.\n\n## Install\n\n```sh\nnpm i -g cli-a\n```\n\n## License\n\nMIT\n",
  });
  fake.addRepo("ana/old", { isArchived: true });
  fake.addRepo("ana/tpl", { isTemplate: true });
  fake.star("bob/lib-x");
  fake.star("eve/tool-y");
  return fake;
}

describe("initial sync, T1 (AC-007)", () => {
  it("one T1 capability per repository, with origin and flags", async () => {
    await catalogFor(anaAccount()).sync();

    expect(capabilities().map(({ id, origin, flags, tier }) => ({ id, origin, flags, tier }))).toEqual([
      { id: "gh:ana/cli-a#", origin: "owned", flags: [], tier: "T1" },
      { id: "gh:ana/old#", origin: "owned", flags: ["archived"], tier: "T1" },
      { id: "gh:ana/tpl#", origin: "owned", flags: ["template"], tier: "T1" },
      { id: "gh:bob/lib-x#", origin: "starred", flags: [], tier: "T1" },
      { id: "gh:eve/tool-y#", origin: "starred", flags: [], tier: "T1" },
    ]);
  });

  it("the card has metadata, topics, languages, license, health and a README summary", async () => {
    await catalogFor(anaAccount()).sync();
    const card = capabilities().find((c) => c.id === "gh:ana/cli-a#")!.card;

    expect(card).toMatchObject({
      name: "cli-a",
      fullName: "ana/cli-a",
      description: "A CLI to convert files.",
      topics: ["cli", "convert"],
      languages: ["TypeScript", "Shell"],
      primaryLanguage: "TypeScript",
      license: "MIT",
      health: { archived: false, template: false, fork: false, stars: 0, forks: 0 },
      readme: {
        title: "cli-a",
        firstParagraph: "Converts files between formats from the terminal.",
        sections: [{ title: "Install", text: "```sh npm i -g cli-a ```" }],
      },
      provenance: { source: "github", tier: "T1" },
    });
    expect((card.provenance as { headOid: string }).headOid).toMatch(/^[0-9a-f]{40}$/);
  });

  it("a starred repository that is also the user's own counts once, as owned", async () => {
    const fake = anaAccount();
    fake.star("ana/cli-a");
    const report = await catalogFor(fake).sync();
    expect(report.repositories).toBe(5);
    expect(capabilities().filter((c) => c.id === "gh:ana/cli-a#").map((c) => c.origin)).toEqual(["owned"]);
  });
});

describe("fork policy (AC-008)", () => {
  function forkAccount(): FakeGitHub {
    const fake = new FakeGitHub("ana");
    fake.addRepo("up/base");
    fake.addRepo("ana/fork-ahead", { fork: { parent: "up/base", aheadBy: 2 } });
    fake.addRepo("ana/fork-even", { fork: { parent: "up/base", aheadBy: 0 } });
    return fake;
  }
  const origins = () => Object.fromEntries(capabilities().map((c) => [c.id, c.origin]));

  it("a fork ahead of its parent is owned, an even fork is external; both carry the fork flag", async () => {
    await catalogFor(forkAccount()).sync();
    expect(origins()).toEqual({ "gh:ana/fork-ahead#": "owned", "gh:ana/fork-even#": "external" });
    expect(capabilities().every((c) => c.flags.includes("fork"))).toBe(true);
  });

  it('forks.countAsOwned = "never" makes both external on the next sync', async () => {
    const fake = forkAccount();
    await catalogFor(fake).sync();
    await catalogFor(fake, { forks: { countAsOwned: "never" } }).sync();
    expect(origins()).toEqual({ "gh:ana/fork-ahead#": "external", "gh:ana/fork-even#": "external" });
  });

  it("the compare result is cached by head OID: an unchanged fork costs no new call", async () => {
    const fake = forkAccount();
    await catalogFor(fake).sync();
    const compares = () => fake.calls.filter((c) => c.name.includes("compare")).length;
    expect(compares()).toBe(2);
    await catalogFor(fake).sync();
    expect(compares()).toBe(2);
    fake.push("ana/fork-even", { "x.txt": "new" });
    await catalogFor(fake).sync();
    expect(compares()).toBe(3);
  });
});

describe("sync report (AC-011)", () => {
  it("reports duration, repositories, capabilities and API calls from the source counter", async () => {
    const fake = anaAccount();
    const report = await catalogFor(fake).sync();
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
    expect(report.repositories).toBe(5);
    expect(report.capabilities).toBe(5);
    expect(report.apiCalls).toBe(fake.apiCalls);
    // L0 detection + one owned page + one starred page (page size 50), then one T2 tree per owned
    // repository (FR-014); none has a collection or workspace manifest, so no file is read.
    expect(report.apiCalls).toBe(3 + 3);
    expect(report.graphqlCost).toBe(fake.cost);
  });

  it("no LLM client exists in the sync path (FR-027)", () => {
    const roots = ["../src", "../../source-github/src"].map((p) => new URL(p, import.meta.url));
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".ts")) files.push(path);
      }
    };
    for (const root of roots) walk(root.pathname.replace(/^\/([A-Za-z]:)/, "$1"));
    expect(files.length).toBeGreaterThan(5);
    const offenders = files.filter((file) => /from\s+["'](openai|@anthropic-ai\/[^"']+|@google\/genai|ollama|@ai-sdk\/[^"']+|ai|langchain[^"']*)["']/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
    for (const pkg of ["core", "source-github"]) {
      const manifest = JSON.parse(readFileSync(new URL(`../../${pkg}/package.json`, import.meta.url), "utf8")) as { dependencies?: Record<string, string> };
      expect(Object.keys(manifest.dependencies ?? {}).filter((d) => /openai|anthropic|genai|ollama|langchain|^ai$/.test(d))).toEqual([]);
    }
  });
});

describe("identity by node id (FR-025)", () => {
  it("same full name with different node ids → two entries; a rename keeps one", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/x", { nodeId: "R_first" });
    await catalogFor(fake).sync();
    fake.delete("ana/x");
    fake.addRepo("ana/x", { nodeId: "R_second" });
    await catalogFor(fake).sync();
    expect(capabilities().map((c) => c.id)).toEqual(["gh:ana/x#", "gh:ana/x#"]);

    fake.rename("ana/x", "ana/y");
    await catalogFor(fake).sync();
    const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
    const second = db.prepare("SELECT id FROM capabilities WHERE repo_node_id = 'R_second'").all();
    db.close();
    expect(second).toEqual([{ id: "gh:ana/y#" }]);
  });
});

describe("atomicity per repository", () => {
  it("a capability that fails to write leaves no repository row behind", async () => {
    const fake = new FakeGitHub("ana");
    fake.addRepo("ana/bad");
    fake.addRepo("ana/good");
    fake.push("ana/good"); // most recent push: written first
    const store = Store.open(join(dataDir, "index.db"), { create: true });
    store.db.exec("CREATE TRIGGER reject_bad BEFORE INSERT ON capabilities WHEN NEW.name = 'bad' BEGIN SELECT RAISE(ABORT, 'rejected'); END");
    store.close();

    await expect(catalogFor(fake).sync()).rejects.toThrow(/rejected/);
    const db = new DatabaseSync(join(dataDir, "index.db"), { readOnly: true });
    const repos = db.prepare("SELECT full_name FROM repositories ORDER BY full_name").all();
    db.close();
    expect(repos).toEqual([{ full_name: "ana/good" }]);
  });
});

describe("without a source", () => {
  it("sync throws source_missing and creates nothing", async () => {
    await expect(createCatalog({ dataDir }).sync()).rejects.toMatchObject({ code: "source_missing" });
    expect(readdirSync(dataDir)).toEqual([]);
  });
});
