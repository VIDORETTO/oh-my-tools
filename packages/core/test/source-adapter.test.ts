import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createCatalog,
  registerSource,
  registeredSources,
  unregisterSource,
  type ChangeHint,
  type FileContent,
  type RepoRelation,
  type SourceAdapter,
  type SourceRepo,
  type TreeEntry,
} from "@oh-my-tools/core";
import { fictionalCollections, type FileTree } from "./fixtures/toolkits/toolkits.ts";

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "omt-adapter-"));
});

afterEach(() => {
  for (const source of registeredSources()) unregisterSource(source.id);
  rmSync(dataDir, { recursive: true, force: true });
});

interface LocalRepo {
  owner: string;
  name: string;
  description: string;
  files: FileTree;
}

function sha(text: string): string {
  return createHash("sha1").update(text).digest("hex");
}

/**
 * A source that is not GitHub: "repositories" are in-memory folders (AC-045). It only implements the
 * public `SourceAdapter` contract; nothing in `packages/core/src` knows about it.
 */
function localFolderSource(id: string, repos: readonly LocalRepo[]): SourceAdapter {
  let calls = 0;
  const head = (repo: LocalRepo) => sha(JSON.stringify(repo.files));
  const toSource = (repo: LocalRepo): SourceRepo => {
    const readme = repo.files["README.md"];
    return {
      nodeId: `${id}:${repo.owner}/${repo.name}`,
      owner: repo.owner,
      name: repo.name,
      fullName: `${repo.owner}/${repo.name}`,
      url: `file:///${repo.owner}/${repo.name}`,
      description: repo.description,
      homepage: null,
      isPrivate: false,
      isFork: false,
      isArchived: false,
      isTemplate: false,
      isEmpty: Object.keys(repo.files).length === 0,
      pushedAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
      stars: 0,
      forks: 0,
      primaryLanguage: null,
      languages: [],
      topics: [],
      license: null,
      latestRelease: null,
      defaultBranch: "main",
      headOid: head(repo),
      readme: readme === undefined ? null : { oid: sha(readme), text: readme },
      parent: null,
    };
  };
  const find = (owner: string, name: string) => repos.find((repo) => repo.owner === owner && repo.name === name);
  return {
    id,
    async detect(): Promise<ChangeHint> {
      calls++;
      const newest = repos[0];
      return {
        starredTotal: 0,
        ownedTotal: repos.length,
        newestStar: null,
        newestOwned: newest === undefined ? null : { nodeId: toSource(newest).nodeId, pushedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", headOid: head(newest) },
      };
    },
    async reconcile(relation: RepoRelation) {
      calls++;
      const items = relation === "owned" ? repos.map(toSource) : [];
      return { items, totalCount: items.length, nextCursor: null };
    },
    async listTree(ref) {
      calls++;
      const repo = find(ref.owner, ref.name);
      if (repo === undefined) return { notModified: false, etag: null, truncated: false, entries: [] };
      const entries = new Map<string, TreeEntry>();
      for (const [path, text] of Object.entries(repo.files)) {
        const parts = path.split("/");
        for (let i = 1; i < parts.length; i++) {
          const dir = parts.slice(0, i).join("/");
          entries.set(dir, { path: dir, type: "tree", sha: sha(dir) });
        }
        entries.set(path, { path, type: "blob", sha: sha(text), size: text.length });
      }
      return { notModified: false, etag: null, truncated: false, entries: [...entries.values()] };
    },
    async readFiles(requests) {
      calls++;
      const out: FileContent[] = [];
      for (const request of requests) {
        const repo = find(request.repo.owner, request.repo.name);
        for (const path of request.paths) {
          const text = repo?.files[path];
          out.push({ repo: request.repo, path, oid: text === undefined ? null : sha(text), text: text ?? null, byteSize: text?.length ?? 0, isBinary: false });
        }
      }
      return out;
    },
    async forkAheadBy() {
      return 0;
    },
    usage() {
      return { apiCalls: calls, graphqlCost: 0 };
    },
  };
}

const demo: LocalRepo[] = [
  { owner: "demo", name: "a", description: "Demo tool a: turns notes into slides.", files: { "README.md": "# a\n\nTurns notes into slides.\n" } },
  { owner: "demo", name: "b", description: "Demo tool b: resizes photos in bulk.", files: { "README.md": "# b\n\nResizes photos in bulk.\n" } },
  // A few unrelated folders, so lexical ranking works on a corpus bigger than two documents.
  { owner: "demo", name: "c", description: "Backs up a database to cloud storage.", files: {} },
  { owner: "demo", name: "d", description: "Checks broken links on a website.", files: {} },
  { owner: "demo", name: "e", description: "Converts markdown to PDF.", files: {} },
  { owner: "demo", name: "f", description: "Records the screen as a GIF.", files: {} },
];

describe("source registry (FR-005)", () => {
  it("registers adapters by kind, lists them and refuses a second adapter with the same id", () => {
    const local = localFolderSource("local", demo);
    registerSource(local);
    expect(registeredSources().map((source) => source.id)).toEqual(["local"]);
    expect(() => registerSource(localFolderSource("local", []))).toThrowError(expect.objectContaining({ code: "invalid_input" }));
    unregisterSource("local");
    expect(registeredSources()).toEqual([]);
  });

  it("AC-045: a registered non-GitHub source syncs and its capabilities appear in find", async () => {
    registerSource(localFolderSource("local", demo));
    const catalog = createCatalog({ dataDir });

    const report = await catalog.sync();
    expect(report.bySource.map((source) => source.sourceId)).toEqual(["local"]);

    const result = await catalog.find({ goal: "turn my notes into slides" });
    expect(result.items[0]?.id).toBe("local:demo/a#");
    const photos = await catalog.find({ goal: "resizes photos" });
    expect(photos.items[0]?.id).toBe("local:demo/b#");
  });

  it("explicit sources passed to createCatalog win over the registry", async () => {
    registerSource(localFolderSource("local", demo));
    const other = localFolderSource("other", [{ owner: "zeca", name: "c", description: "Zeca tool c: counts words.", files: {} }]);
    const report = await createCatalog({ dataDir, sources: [other] }).sync();
    expect(report.bySource.map((source) => source.sourceId)).toEqual(["other"]);
  });

  it("AC-044: a toolkit of the fictional account joana with ferramentas/ and pacotes/ is segmented by structure", async () => {
    registerSource(localFolderSource("local", [{ owner: "joana", name: "kit", description: "Joana's kit.", files: fictionalCollections }]));
    const catalog = createCatalog({ dataDir, config: { toolkits: ["joana/kit"] } });
    await catalog.sync();

    const found = await catalog.find({ goal: "planilhas" });
    expect(found.items.map((item) => item.id)).toContain("local:joana/kit#ferramentas/conversor");
    const t2 = await Promise.all(
      ["ferramentas/conversor", "ferramentas/extrator-pdf", "pacotes/cores", "pacotes/datas"].map((path) => catalog.show(`local:joana/kit#${path}`)),
    );
    expect(t2.map((capability) => capability.id)).toEqual([
      "local:joana/kit#ferramentas/conversor",
      "local:joana/kit#ferramentas/extrator-pdf",
      "local:joana/kit#pacotes/cores",
      "local:joana/kit#pacotes/datas",
    ]);
    await expect(catalog.show("local:joana/kit#ferramentas/rascunho")).rejects.toMatchObject({ code: "capability_not_found" });
  });
});
