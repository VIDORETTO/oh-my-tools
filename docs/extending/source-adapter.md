# Writing a source adapter

oh-my-tools reads capabilities from *sources*. GitHub is the first one (`@oh-my-tools/source-github`); any other source (a local folder, another forge, a package registry) plugs in through the same interface, without changing `@oh-my-tools/core` (FR-005).

## The contract

A source implements `SourceAdapter` from `@oh-my-tools/core` (`packages/core/src/sources/adapter.ts`). The sync engine calls it by levels, cheapest first:

| Member | Level | What it returns |
| --- | --- | --- |
| `id` | — | Stable source id stored with every repository, such as `github` or `local`. Unique among registered sources. |
| `detect()` | L0 | A `ChangeHint`: totals of owned and starred items and the newest of each. Equal hints between two runs mean "nothing changed", so make it cheap. |
| `reconcile(relation, cursor)` | L1 | One page of `SourceRepo` for `"owned"` or `"starred"`, with `totalCount` and `nextCursor` (`null` on the last page). Return an empty page for a relation the source does not have. |
| `listTree(repo, oid, etag?)` | L2 | Every file and folder at revision `oid` (`TreeEntry` with `path`, `type`, `sha`). Return `{ notModified: true }` when `etag` still matches. Used for toolkits and owned repositories (T2 extraction). |
| `readFiles(requests)` | L3 | File contents; `text: null` and `oid: null` for a missing file, `isBinary: true` for a binary one. |
| `forkAheadBy(repo)` | — | Commits a fork has that its parent does not; return `0` when the source has no forks. |
| `usage()` | — | Calls and cost so far (`apiCalls`, `graphqlCost`, optional `rate`), shown by `omt sync` and `omt status`. |

Rules the engine relies on:

- `nodeId` identifies an item for life, across renames. `owner`/`name` may change; the old public id is kept as an alias.
- `headOid` changes whenever the content changes; the engine uses it to skip unchanged repositories.
- Text read from a source is third-party content: the core sanitizes it, so the adapter returns it raw.
- The adapter only reads. It must never write to the source.

## Registering a source

The composition point (the CLI, a script, an extension) registers the adapter; the core never imports a source package:

```ts
import { createCatalog, registerSource } from "@oh-my-tools/core";

registerSource(myFolderSource);          // throws `invalid_input` if the id is already registered
const catalog = createCatalog();         // uses the registered sources
await catalog.sync();
const result = await catalog.find({ goal: "resize photos in bulk" });
```

`createCatalog({ sources: [...] })` still takes an explicit list; when given, it wins over the registry. `unregisterSource(id)` and `registeredSources()` complete the API.

## Toolkits and structure

Toolkit segmentation works from the tree the adapter returns, not from folder names: a child folder with its own README or manifest (`SKILL.md`, `package.json`, `pyproject.toml`, `AGENTS.md`, …) becomes its own capability, whatever the collection folder is called (AC-044). Mark a repository as a toolkit with `toolkits = ["owner/repo"]` in `config.toml`.

## Known limit

Public capability ids currently use the `gh:<owner>/<repo>#<path>` form for every source (spec FR-025, plan item 6). A non-GitHub source therefore gets `gh:`-prefixed ids until the id format gains a source prefix.

## Reference implementation

`packages/core/test/source-adapter.test.ts` has a complete in-memory adapter (`localFolderSource`) that syncs, is found by `find` and gets its toolkit segmented, with no change to the core.
