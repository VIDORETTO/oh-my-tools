# Verification

<!-- GENERATED from evidence/*.json. Evidence records are canonical. -->

## EV-001 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, npm 11.6.2 (vitest 5.1.2 engines exclude Node 25: EBADENGINE warning only)
- Tested revision: `local:85b45ccd6610c993333db279f8070e0ea99252821dacb290b24989970145dc29`
- Timestamp: `2026-12-07T23:52:03+00:00`
- Observations: exit=0; 2.66s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-002 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `GitHub Actions .github/workflows/ci.yml: npm ci && npm run check on ubuntu-latest/windows-latest x Node 24.x/26.x (FR-029, SC-006)`
- Execution: `observed_only`
- Environment: OS=Windows-11-10.0.26300-SP0; Python=3.14.2
- Tested revision: `local:0ed312deb5dbadbfb0e3e8b0f622630efaf389316f6ccf5582fbc40e5212c634`
- Timestamp: `2026-12-07T23:52:07+00:00`
- Observations: Local run on Node 25.2.1 only; Node 24.x and 26.x untested locally.
- Evidence refs: none
- Limitations: Remote GitHub repository does not exist yet (author creates it); no push allowed. Workflow written but never observed running. Evidence invalidated because an input changed.

## EV-003 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, npm 11.6.2 (vitest 5.1.2 engines exclude Node 25: EBADENGINE warning only)
- Tested revision: `local:7cb5cdc65121b52d8a86dc6cfddff42d100967768ef90a7b64e6d07c161475ac`
- Timestamp: `2026-12-07T23:56:25+00:00`
- Observations: exit=0; 4.02s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-004 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, npm 11.6.2; fake gh/keyring/fetch, no network
- Tested revision: `local:3cb10068666f5dac24640304c21e9547b1e63ef392540a47705fa9c4eddcb595`
- Timestamp: `2026-12-07T23:56:32+00:00`
- Observations: exit=0; 2.24s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-005 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`
- Procedure: `Manual, authorized by the author: npx omt auth status with the real gh session on Windows (one GET /user)`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, gh authenticated
- Tested revision: `local:dabef774faadd4d41722548b16ff6ef8d5c10a19ddfbae210aeb2278fdcbf1b7`
- Timestamp: `2026-12-08T00:24:13+00:00`
- Observations: Exit 0. Showed the author's account, credential source 'GitHub CLI (gh) session', read-only notice, and write-scope warning listing gist, repo. No token in the output.
- Evidence refs: none
- Limitations: AC-002 (real OS vault write) not exercised manually; covered with a fake keyring only. Evidence invalidated because an input changed.

## EV-006 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE warning, node:sqlite ExperimentalWarning), npm workspaces
- Tested revision: `local:7137590d9dd0783ba4e9f491f8cdd3fd46876603e330912a60ccb8c3d584055f`
- Timestamp: `2026-12-08T00:50:13+00:00`
- Observations: exit=0; 5.81s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-007 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE warning)
- Tested revision: `local:e94b1101c44d05469eeb4fb1a266e10427b37c6c3d00829fec0d2218d80c2156`
- Timestamp: `2026-12-08T00:50:22+00:00`
- Observations: exit=0; 2.22s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-008 — stale

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; plan asks >=24.15), gh authenticated (keyring), real GitHub account of the author, read-only, authorized by the author
- Tested revision: `local:9762d6793773f72a3aae60a1f665fb014043b46d3ab50a526121e6c7d88846ce`
- Timestamp: `2026-12-08T00:53:13+00:00`
- Observations: exit=0; 164.07s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-009 — stale

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Python 3.14, git; offline (no GitHub calls)
- Tested revision: `local:5d12e65bd1688357425a073c0240e4b5b21ee8a4af709030c11f557044980134`
- Timestamp: `2026-12-08T00:54:34+00:00`
- Observations: exit=0; 0.11s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-010 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network
- Tested revision: `local:0539e13bb30e0e23a3b1696abe57f13ef1456f798f534cbf6036d44e97c8aaac`
- Timestamp: `2026-12-08T01:01:28+00:00`
- Observations: exit=1; 8.79s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-011 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network
- Tested revision: `local:68626201e9161e9f763c28de77c4d8e613085078b83dc0df38694915291ef05e`
- Timestamp: `2026-12-08T01:02:02+00:00`
- Observations: exit=0; 8.9s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-012 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network
- Tested revision: `local:ec169e1f1bd044f996bb969689e36fbe1966ac6c167ed6ff67c1161d31d8a6ca`
- Timestamp: `2026-12-08T01:03:39+00:00`
- Observations: exit=0; 28.89s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-013 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network
- Tested revision: `local:678be7ff4438b17c01454e0346db49c4f51f6594c08b1386bdb233ca09cc7000`
- Timestamp: `2026-12-08T01:03:42+00:00`
- Observations: exit=0; 2.26s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-014 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network
- Tested revision: `local:a06cfc347e3c4d4a606c1a93fe12ee3752d3a3863b5856f04fe9294ffcda203c`
- Timestamp: `2026-12-08T01:04:10+00:00`
- Observations: exit=0; 27.39s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-015 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network; rerun after TK-005 wired sanitize() into card.ts
- Tested revision: `local:13c4aee5ec612b62d10e9726cdb052747eb49c7a49a2d7d626cc2b5914310502`
- Timestamp: `2026-12-08T01:56:29+00:00`
- Observations: exit=0; 27.36s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-016 — stale

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fixtures and fake GitHub only, no network
- Tested revision: `local:e544d2b4ab43d891fa1ac75bf6c9c41171178fe19ea1f5a06c8209af74a3f32d`
- Timestamp: `2026-12-08T01:57:03+00:00`
- Observations: exit=0; 27.34s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-017 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fixtures and fake GitHub only, no GitHub network; rerun after TK-006 (find wired in catalog.ts, migration 003, invalid_input, zod dependency)
- Tested revision: `local:3d0086b166458e9e937c1e1a7c5a360b0f9d367dd4fabfbcb4ede4bb72c11166`
- Timestamp: `2026-12-08T02:03:45+00:00`
- Observations: exit=0; 28.86s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-018 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network; rerun after TK-006 wired find into catalog.ts
- Tested revision: `local:5c718d3916937c60e7699842af66acc9b28af78d77acbe61c7b2b1f82cb17de1`
- Timestamp: `2026-12-08T02:04:18+00:00`
- Observations: exit=0; 27.41s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-019 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning, SQLite FTS5 from node:sqlite); fictional catalog fixture only, no network
- Tested revision: `local:1bff7c81ae292b817d090a50aba4ab6249ae40c1c24abb2340d264f2cde98127`
- Timestamp: `2026-12-08T02:04:25+00:00`
- Observations: exit=0; 1.45s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-020 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fixtures and fake GitHub only, no GitHub network; rerun after FD-005 fix (TK-005: description/topics/homepage sanitized in buildT1Card)
- Tested revision: `local:fe6a038afc76d359b8ee7357bd72a209ce144eaba18ae720f19676e5b99be6ce`
- Timestamp: `2026-12-08T02:14:39+00:00`
- Observations: exit=0; 29.05s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-021 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fake GitHub only, no network; rerun after FD-005 fix (TK-005: description/topics/homepage sanitized in buildT1Card)
- Tested revision: `local:178970e05e19b2d2669c4e54d787df6eb746f0b3c568daacac38fd259865c884`
- Timestamp: `2026-12-08T02:15:14+00:00`
- Observations: exit=0; 27.46s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-022 — stale

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fixtures and fake GitHub only, no network; FD-005 fix: description/topics/homepage sanitized in buildT1Card, flags merged
- Tested revision: `local:1dbb7e283e7e9040211f21131886c7de5e4fc3081949df7ce1fcf8bd0eac0d0e`
- Timestamp: `2026-12-08T02:15:46+00:00`
- Observations: exit=0; 27.44s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-023 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); fixtures and fake GitHub only, no GitHub network; rerun after TK-007 (golden_invalid error code, smol-toml 1.9.1, core/eval/golden.ts)
- Tested revision: `local:8cb45aabd93f72712d10e86b0762bae33d17c3db69a393451e506554e115af27`
- Timestamp: `2026-12-08T02:18:57+00:00`
- Observations: exit=0; 29.44s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-024 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning, SQLite FTS5 from node:sqlite); fictional catalog fixture only, no network; rerun after TK-007 added golden_invalid to errors.ts and smol-toml to core package.json
- Tested revision: `local:edf6282cce87ad5862744a3ab03edeb08ea389c9125948b89477e82fa471d419`
- Timestamp: `2026-12-08T02:18:59+00:00`
- Observations: exit=0; 1.49s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-025 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); smol-toml 1.9.1; fictional catalog fixture only, no network, no author data
- Tested revision: `local:655e25774f088593129003c3c6689b90f76dd7beeeb1e72773fc630b07229e93`
- Timestamp: `2026-12-08T02:19:06+00:00`
- Observations: exit=0; 1.09s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-026 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx scripts/golden/draft.ts --out eval/local/golden.draft.toml (real catalog) + author review: eval/local/golden.toml with >= 60 confirmed queries, PT and EN, ~30% none`
- Execution: `observed_only`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1
- Tested revision: `local:92295c20c2005222884aeab8c78644214a4b039684552e72619255611836b127`
- Timestamp: `2026-12-08T02:19:13+00:00`
- Observations: Draft script validated end to end against the fictional catalog only (21 queries, 6 none, refuses versioned output paths).
- Evidence refs: none
- Limitations: Not executed: needs the author's real catalog (no omt sync with the real account authorized in this session) and labels that only the author can decide (FR-024, SC-007). Evidence invalidated because an input changed.

## EV-027 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:d88201b833b4c33dadb9ac1b5712f13c26ebbe357d68bf8431e9540b1c58b35c`
- Timestamp: `2026-12-08T02:38:58+00:00`
- Observations: exit=0; 77.93s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-028 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:d56aa7a617386c2fd7046e5b89f5c4af42713afb39c7157eb26ec42b22fc4f74`
- Timestamp: `2026-12-08T02:39:01+00:00`
- Observations: exit=0; 2.25s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-029 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:7de216a13feab59bda4817a80652e2b848a6967a2d693eba03ec2e90b8b2372d`
- Timestamp: `2026-12-08T02:39:40+00:00`
- Observations: exit=0; 38.4s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-030 — stale

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:ae90317efc454c2cd36ff366304df0d98cdc2c9203b4f63965af882fa76ae8f3`
- Timestamp: `2026-12-08T02:40:19+00:00`
- Observations: exit=0; 38.4s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-031 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:960267646559bafe2c837c4a319805e51b24de42030ad692417b136b3fa6432f`
- Timestamp: `2026-12-08T02:40:21+00:00`
- Observations: exit=0; 1.48s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-032 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub only, no network. Rename/transfer/archive/README of a starred repo are seen by the daily full reconciliation (ADR-004 consequences; tests move the injected clock 24h); show() here is the minimal alias-resolving lookup, levels come with TK-011
- Tested revision: `local:73d7d8c7ec1ab503ac4dea9532c7a1b696122d96b011e560fd7791ea86aae412`
- Timestamp: `2026-12-08T02:41:45+00:00`
- Observations: exit=0; 76.67s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-033 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `GitHub Actions .github/workflows/ci.yml: npm ci && npm run check on ubuntu-latest/windows-latest x Node 24.x/26.x (FR-029, SC-006)`
- Execution: `executed`
- Environment: GitHub Actions run 48060124669 (PR #1, commit 2cfc25f): ubuntu-latest/windows-latest × Node 24.x/26.x
- Tested revision: `local:0ed312deb5dbadbfb0e3e8b0f622630efaf389316f6ccf5582fbc40e5212c634`
- Timestamp: `2026-12-09T01:56:12+00:00`
- Observations: gh run view 48060124669: 4/4 jobs passed (windows 26.x 2m47s, windows 24.x 2m54s, ubuntu 24.x 2m20s, ubuntu 26.x 2m20s); npm ci + npm run check green on clean runners.
- Evidence refs: `https://github.com/VIDORETTO/oh-my-tools/actions/runs/48060124669`
- Limitations: Evidence invalidated because an input changed.

## EV-034 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash
- Tested revision: `local:40847b86c0225f4ccf5a48acfb60f0f8ad77d097f3d9c1ae1e6769930a0e6d86`
- Timestamp: `2026-12-09T02:13:05+00:00`
- Observations: exit=0; 78.26s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-035 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash
- Tested revision: `local:d024409715dd78a7660f464625a2c3d43a3727060b6df7bb0bc886a233c3996f`
- Timestamp: `2026-12-09T02:13:44+00:00`
- Observations: exit=0; 38.48s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-036 — stale

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash
- Tested revision: `local:14fbc0e5e986a5c991acca536e3336c7ad0c169a7f69e79440a4cc875bd4059a`
- Timestamp: `2026-12-09T02:14:23+00:00`
- Observations: exit=0; 38.48s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-037 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash
- Tested revision: `local:3ea5b60851bc9537cacf28ebe62e9d15bd8c6bce2c77af3afa4330f525c9a89c`
- Timestamp: `2026-12-09T02:14:25+00:00`
- Observations: exit=0; 1.59s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-038 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash
- Tested revision: `local:97e4dc902aff435ad5fc5ac744ac7e2e614eca4ef3efb24e17b1101b3c3676a2`
- Timestamp: `2026-12-09T02:15:42+00:00`
- Observations: exit=0; 76.52s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-039 — stale

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network
- Tested revision: `local:064e7026783c6e31c90d124b93b03aeb8b4b6e375a0d77269d23ea9ee625cef3`
- Timestamp: `2026-12-09T02:16:55+00:00`
- Observations: exit=0; 66.44s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-040 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:a406e27ea7cf9b9d51edb8a063e55a37816bd406c63b0e41bdf84e0bcf2d6be3`
- Timestamp: `2026-12-09T02:35:55+00:00`
- Observations: exit=0; 78.08s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-041 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:e3a8e016767be33899a771aeec7ad34892ec374f179c82727b51016b11e3c09b`
- Timestamp: `2026-12-09T02:35:59+00:00`
- Observations: exit=0; 2.32s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-042 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:1237ab80f7ff28e39bfdef51815cbf3f970d3baa63af83f17d56b27e198a9014`
- Timestamp: `2026-12-09T02:36:38+00:00`
- Observations: exit=0; 38.5s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-043 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:f85e0ec5c4399c14cdc84f0b1f970fbb4081002ac9fc4bf9fb2ebcf19a3821de`
- Timestamp: `2026-12-09T02:36:40+00:00`
- Observations: exit=0; 1.54s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-044 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:734aab265ce01159d2832fdb610099d63b45db8558a382d4b87b14b9a3868d7a`
- Timestamp: `2026-12-09T02:37:57+00:00`
- Observations: exit=0; 76.42s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-045 — stale

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:0e73eb2901ecc9ebf470b80c4c0a92dce249cba8223820ec0998c7eef1d64d56`
- Timestamp: `2026-12-09T02:39:05+00:00`
- Observations: exit=0; 66.4s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-046 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-010 (lock, budget, resume) changed covered files.
- Tested revision: `local:2bc53c249702f66e6a58cc91da44e6b8421d6b9b6d58edc3febcf6e4fbb68a27`
- Timestamp: `2026-12-09T02:39:06+00:00`
- Observations: exit=0; 1.07s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-047 — stale

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network; AC-029/AC-030 with real Node child processes (SIGKILL = TerminateProcess on Windows). Linux not run locally: covered by the PR CI once pushed.
- Tested revision: `local:2f31664b4385223ba763fec3347ef02177a9d632dd686365b0d730415ea135fb`
- Timestamp: `2026-12-09T02:40:44+00:00`
- Observations: exit=0; 74.53s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-048 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:945448c709fba7bbca773a91d90c8b1e29bc550195b634777c831d4950110961`
- Timestamp: `2026-12-09T03:00:35+00:00`
- Observations: exit=0; 77.99s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-049 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:6ec98a661aaa5949368834026c0d48a22237d924507148ff6d0ff02ea2c5b3c6`
- Timestamp: `2026-12-09T03:01:16+00:00`
- Observations: exit=0; 38.39s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-050 — stale

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:e1d9c72ce815713bb4ba97a18c5315680fc4f7264bbcb2ea1e00ab8152cb6e2e`
- Timestamp: `2026-12-09T03:01:55+00:00`
- Observations: exit=0; 38.38s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-051 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:fa3865a0d4cec2815367283a4e2e1733b7cfa2d988b9ddaa09a85e8c0b757356`
- Timestamp: `2026-12-09T03:01:57+00:00`
- Observations: exit=0; 1.51s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-052 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:2a7551f1fdd97ae7e155ed706b60e21bc3b9d9601561002745813ad37436d2e8`
- Timestamp: `2026-12-09T03:01:58+00:00`
- Observations: exit=0; 1.08s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-053 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:55432b3b4517aaf58273acc5eb37b73417450eb5e25c104e1773097a81aba8a4`
- Timestamp: `2026-12-09T03:03:15+00:00`
- Observations: exit=0; 76.44s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-054 — stale

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:53e02007cc373c59c6f08af961c7cade3575c0f065b69219914637bc52adaa5a`
- Timestamp: `2026-12-09T03:04:23+00:00`
- Observations: exit=0; 66.43s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-055 — stale

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files. AC-029/AC-030 with real Node child processes (SIGKILL = TerminateProcess on Windows). Linux not run locally: covered by the PR CI once pushed.
- Tested revision: `local:4212137119f34319abc0b767f20bef23f2a6dfaef542e5037cd2780adcf3dba1`
- Timestamp: `2026-12-09T03:05:38+00:00`
- Observations: exit=0; 74.52s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-056 — stale

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Full suite (npm run check) also passed: 222 tests.
- Tested revision: `local:6ef6fe8156e685f19b96c063ceccfc4a51472452c4d256cfae2548e011f98ef6`
- Timestamp: `2026-12-09T03:05:59+00:00`
- Observations: exit=0; 13.81s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-057 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:592082fcc2701c789f3ddaf54685206911ea587804b3209a8f370d9b6fc6b7a8`
- Timestamp: `2026-12-09T10:54:42+00:00`
- Observations: exit=0; 79.08s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-058 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:23d686b2947db582463b2c8dc02c9e605166f361639f43d5399c40b0f84bf88d`
- Timestamp: `2026-12-09T10:55:25+00:00`
- Observations: exit=0; 38.42s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-059 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:b2b6c78220cf3326e7acbb2a57f526e162d7d60503b8ae30b34b45fe0b553b3b`
- Timestamp: `2026-12-09T10:55:27+00:00`
- Observations: exit=0; 1.5s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-060 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:03f8c667a9fd2610e048be63ecd3ef44e72724bedda73ffe4616f27c088df804`
- Timestamp: `2026-12-09T10:56:46+00:00`
- Observations: exit=0; 76.37s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-061 — stale

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:6815891435291267374fce9683e544fe9b94890c09c0036b1eff7b5e2e5c1c96`
- Timestamp: `2026-12-09T10:58:01+00:00`
- Observations: exit=0; 73.44s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-062 — stale

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:0b0b25a8d62b855651fec0ad0d9583fea41e9f4bcb581bac018cb984974ee8fc`
- Timestamp: `2026-12-09T10:59:16+00:00`
- Observations: exit=0; 74.48s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-063 — stale

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:c01380106b7b63f36ecf988f0b9042f70a4c6dd101d89bf15ec2fd5455cc95a7`
- Timestamp: `2026-12-09T10:59:30+00:00`
- Observations: exit=0; 13.78s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-064 — stale

- Ticket: `TK-012`
- Acceptance: `AC-009`
- Procedure: `npx tsx scripts/spikes/s2-extraction.ts --out docs/spikes/S2-extraction.md && npx vitest run packages/core/test/extract`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15), Git Bash. The command analyses offline the cache of the real GitHub reads made earlier in this session with the same script (--fetch: 3 trees REST + 4 GraphQL reads, 4 points; read-only, gh authenticated as the author). The truth for dev-toolkit was derived from the tree by the executor, not confirmed by the author. Ajustes were tuned on the same repositories that measure them.
- Tested revision: `local:3305dee290086635e12b67f954cc055dd69e1f05e91c3160c5b37627184b14c4`
- Timestamp: `2026-12-09T10:59:41+00:00`
- Observations: exit=0; 2.93s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-065 — stale

- Ticket: `TK-012`
- Acceptance: `AC-009`
- Procedure: `npx tsx scripts/spikes/s2-extraction.ts --out docs/spikes/S2-extraction.md && npx vitest run packages/core/test/extract`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15), Git Bash. The command analyses offline the cache of the real GitHub reads made earlier in this session with the same script (--fetch: 3 trees REST + 4 GraphQL reads, 4 points; read-only, gh authenticated as the author). The truth for dev-toolkit was derived from the tree by the executor, not confirmed by the author. Ajustes were tuned on the same repositories that measure them.
- Tested revision: `local:e9675d27e9b81c3ddd4db8fe673d16cdefc6602240957b2c6279b677fa2615d6`
- Timestamp: `2026-12-09T11:00:16+00:00`
- Observations: exit=0; 2.67s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-066 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:9f729a0947976aa4a15345707592ac6b6e361f446b9b8b725b23d11935e54135`
- Timestamp: `2026-12-10T00:41:14+00:00`
- Observations: exit=0; 78.03s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-067 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:12a488d8a68a7ef895397f84cf6c5d645a15183e1199eee2ae0e75e3826ef363`
- Timestamp: `2026-12-10T00:41:16+00:00`
- Observations: exit=0; 2.25s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-068 — stale

- Ticket: `TK-003`
- Acceptance: `AC-001`
- Procedure: `Manual, authorized by the author: npx tsx packages/cli/src/bin.ts auth status with the real gh session on Windows (one GET /user)`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; real GitHub, author's gh session.
- Tested revision: `local:2c3c2a6faae2e736b2a3d1989f1f09433bf14bd447f50838c6bd210c5bc6a079`
- Timestamp: `2026-12-10T00:54:01+00:00`
- Observations: Exit 0. Showed the author's account, credential source 'GitHub CLI (gh) session', read-only notice, and write-scope warning listing gist, repo. No token in the output. Re-run after auth.ts only gained export keywords (TK-013).
- Evidence refs: none
- Limitations: AC-002 (real OS vault write) not exercised manually; covered with a fake keyring only. Evidence invalidated because an input changed.

## EV-069 — stale

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:568e3a5ee760915b42bd0174ec3917de8dc297c6bfbffa78b78d9f6f469e9d75`
- Timestamp: `2026-12-10T00:54:42+00:00`
- Observations: exit=0; 38.48s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-070 — stale

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:24b7f9e42a394ddce95e32c169a624b59658ff6594f9b4f2a183edc128cdc43e`
- Timestamp: `2026-12-10T00:54:44+00:00`
- Observations: exit=0; 1.59s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-071 — stale

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:7287703b0abb6df2c664c93cb3a0d0bf4369d0b67588a46ca90c018d8d1b657e`
- Timestamp: `2026-12-10T00:56:02+00:00`
- Observations: exit=0; 76.47s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-072 — stale

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:cc1cfdb25c13eb60f52e5891fffce05c071d92c7b46405db469b4af33826ad80`
- Timestamp: `2026-12-10T00:57:16+00:00`
- Observations: exit=0; 73.43s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-073 — stale

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:0a0da1aa6d9cf2f15b6dc4d7efb75d5620eb7984017c63ee9c455493e8c3d391`
- Timestamp: `2026-12-10T00:58:33+00:00`
- Observations: exit=0; 76.23s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-074 — stale

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:42ca698f688e045d990e634ae31a52c92a7956ae43ceb3239c65fc9c40c578e6`
- Timestamp: `2026-12-10T00:58:47+00:00`
- Observations: exit=0; 13.84s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-075 — stale

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:eea0c6412783048ac0c503b578b61b94f9cc25514de03404b74d28aa9b6d3793`
- Timestamp: `2026-12-10T00:59:02+00:00`
- Observations: exit=0; 5.14s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-076 — stale

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`
- Procedure: `Manual on the author's Windows: npx tsx packages/cli/src/bin.ts init (interactive, real gh session) through the first sync`
- Execution: `observed_only`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash.
- Tested revision: `local:2c51e2902e1217706a214ba60dc02d88f9f299c5b99b1e300813256fbb9f648c`
- Timestamp: `2026-12-10T00:59:10+00:00`
- Observations: 
- Evidence refs: none
- Limitations: Not run: the clack prompts need the author's interactive terminal, and the first real sync (T2_VERSION 3 re-reads trees of own/toolkit repos) needs the author's authorization of its GitHub cost. Evidence invalidated because an input changed.

## EV-077 — stale

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`
- Procedure: `Manual, authorized by the author on 2026-12-09: npx tsx packages/cli/src/bin.ts init --yes with the real gh session on Windows, through the first real sync`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; real gh CLI session; data dir %APPDATA%\oh-my-tools (existing index.db with 188 capabilities).
- Tested revision: `local:2c51e2902e1217706a214ba60dc02d88f9f299c5b99b1e300813256fbb9f648c`
- Timestamp: `2026-12-10T01:16:05+00:00`
- Observations: exit=0; 108 s. gh session reused without asking for a token; screen says oh-my-tools only makes read requests; write scopes (gist, repo) detected and warned, with the read-only token option. Questions shown in plain language with recommended defaults (sign-in, sources owned+starred, toolkits none, forks when_ahead); config.toml written and readable, no token in config.toml or output (regex scan: 0 hits). First sync: 193 repositories (40 own, 154 starred) in 105.4 s; catalog 478 capabilities; GitHub 76 API calls (36 GraphQL points); no AI model used.
- Evidence refs: none
- Limitations: Run with --yes (no TTY for the agent): the recommended answers were accepted automatically, so typing in the clack prompts was not exercised here (covered by the Prompter tests in EV-075). The offer to switch to a read-only token was shown but declined by default. Real cost (76 calls) was above the 6-15 estimated to the author before the run. Evidence invalidated because an input changed.

## EV-078 — stale

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash.
- Tested revision: `local:8e9466a8190dcd28324111add14f860fa5ce5f5356bb0f69c36ed57454def9de`
- Timestamp: `2026-12-10T01:23:32+00:00`
- Observations: exit=0; 78.06s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-079 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `GitHub Actions .github/workflows/ci.yml: npm ci && npm run check on ubuntu-latest/windows-latest x Node 24.x/26.x (FR-029, SC-006)`
- Execution: `executed`
- Environment: GitHub Actions run 48449018500 (PR #1, commit 5622888): ubuntu-latest/windows-latest × Node 24.x/26.x
- Tested revision: `local:ba0541e495d0e55dc253df4c1e8f51484b9f76db87ee924f8aceddb17803e075`
- Timestamp: `2026-12-10T01:37:53+00:00`
- Observations: gh run view 48449018500: 4/4 jobs passed (windows 24.x 6m51s, windows 26.x 6m45s, ubuntu 26.x 5m03s, ubuntu 24.x 5m02s); npm ci + npm run check green on clean runners.
- Evidence refs: `https://github.com/VIDORETTO/oh-my-tools/actions/runs/48449018500`
- Limitations: none recorded

## EV-080 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:3a75cdc9a90fb6df58b348f41210e030a9de1f34c5e2d43531e5674ed828d1e8`
- Timestamp: `2026-12-10T01:38:14+00:00`
- Observations: exit=0; 2.31s
- Evidence refs: none
- Limitations: none recorded

## EV-081 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`
- Procedure: `Manual, authorized by the author: npx tsx packages/cli/src/bin.ts auth status with the real gh session on Windows (one GET /user)`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; real GitHub, author's gh session.
- Tested revision: `local:031f09a6e7c80a84619c22faa4d272235ddcfbba1208cd426a19da9107aaba82`
- Timestamp: `2026-12-10T01:38:26+00:00`
- Observations: Exit 0. Showed the author's account, credential source 'GitHub CLI (gh) session', read-only notice, and write-scope warning listing gist, repo. No token in the output. Re-run at commit 5622888 after spec/plan rev 2.
- Evidence refs: none
- Limitations: none recorded

## EV-082 — stale

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Python 3.14, git; offline (no GitHub calls)
- Tested revision: `local:1ddad5a5b1cfc86ed694afd50348d47ff55698311fc7593dc9a705466f40262d`
- Timestamp: `2026-12-10T01:38:28+00:00`
- Observations: exit=0; 0.12s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-083 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; plan asks >=24.15), gh authenticated (keyring), real GitHub account of the author, read-only, authorized by the author
- Tested revision: `local:9c298dee4353029c15bdbd837c237e9f9c3cc8a22e194b8eadbe9e00faed5955`
- Timestamp: `2026-12-10T01:40:58+00:00`
- Observations: exit=0; 148.73s
- Evidence refs: none
- Limitations: none recorded

## EV-084 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Python 3.14, git; offline (no GitHub calls)
- Tested revision: `local:bcc04a30079dfd38b171ec958f6f46e31af59725a369af39a59d2b271ef96e22`
- Timestamp: `2026-12-10T01:41:09+00:00`
- Observations: exit=0; 0.12s
- Evidence refs: none
- Limitations: none recorded

## EV-085 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:acad9e58fd16f2a06b1d783b5462fec2edb57e4fcb89b34b73d8e1f0cc9a6c15`
- Timestamp: `2026-12-10T01:41:53+00:00`
- Observations: exit=0; 38.46s
- Evidence refs: none
- Limitations: none recorded

## EV-086 — passed

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:3d89584e54c86c70264e3f641b52d3e9b4ed7fe93281fa62a54f37ecfee43c01`
- Timestamp: `2026-12-10T01:42:32+00:00`
- Observations: exit=0; 38.43s
- Evidence refs: none
- Limitations: none recorded

## EV-087 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:63ff4e5af319129bb71f7d1d6aead29866075f2e4e1cc2d382121c5bc2ab94bd`
- Timestamp: `2026-12-10T01:42:35+00:00`
- Observations: exit=0; 1.55s
- Evidence refs: none
- Limitations: none recorded

## EV-088 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network. Re-run after TK-011 (omt show, usage in T2 card, FD-006 sanitize) changed covered files.
- Tested revision: `local:aa27d71181e88e63725d16412813ccdd9fa90660afe38f2a24ec537d32295460`
- Timestamp: `2026-12-10T01:42:40+00:00`
- Observations: exit=0; 1.07s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-089 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:0c2f592d99ed6b0ace8c723b164dea41fb9ec2651dca7675bcd86fcba9184ea9`
- Timestamp: `2026-12-10T01:43:57+00:00`
- Observations: exit=0; 76.44s
- Evidence refs: none
- Limitations: none recorded

## EV-090 — passed

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:f6c3deed3b9347a5b984459799d2777c0ba12e75391c0db968c9978cf6035f58`
- Timestamp: `2026-12-10T01:45:11+00:00`
- Observations: exit=0; 73.42s
- Evidence refs: none
- Limitations: none recorded

## EV-091 — passed

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:4338eef675ea535e1d4251f58753c39aac1f588dd4de87c6d66cf329e8dcf8bb`
- Timestamp: `2026-12-10T01:46:27+00:00`
- Observations: exit=0; 74.62s
- Evidence refs: none
- Limitations: none recorded

## EV-092 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:4f130b6dd11c072d00d2ba9af6a15db6455a6a7e958f440506b273a5fb14cc21`
- Timestamp: `2026-12-10T01:46:42+00:00`
- Observations: exit=0; 13.78s
- Evidence refs: none
- Limitations: none recorded

## EV-093 — passed

- Ticket: `TK-012`
- Acceptance: `AC-009`
- Procedure: `npx tsx scripts/spikes/s2-extraction.ts --out docs/spikes/S2-extraction.md && npx vitest run packages/core/test/extract`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15), Git Bash. The command analyses offline the cache of the real GitHub reads made earlier in this session with the same script (--fetch: 3 trees REST + 4 GraphQL reads, 4 points; read-only, gh authenticated as the author). The truth for dev-toolkit was derived from the tree by the executor, not confirmed by the author. Ajustes were tuned on the same repositories that measure them.
- Tested revision: `local:3ef4038f8fb36d5513c67204f5c750a2265ab2850f23d02e6058936ca9238156`
- Timestamp: `2026-12-10T01:46:51+00:00`
- Observations: exit=0; 2.58s
- Evidence refs: none
- Limitations: none recorded

## EV-094 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1 (not LTS; plan asks >=24.15, CI covers 24.x/26.x), Git Bash; GitHub fake, no network.
- Tested revision: `local:33654351711f8950a381e3b54684a76db3e4b152b3ef31b7250fe6d96bb38beb`
- Timestamp: `2026-12-10T01:46:56+00:00`
- Observations: exit=0; 5.03s
- Evidence refs: none
- Limitations: none recorded

## EV-095 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`
- Procedure: `Manual, authorized by the author on 2026-12-09: npx tsx packages/cli/src/bin.ts init --yes with the real gh session on Windows, through the first real sync`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; real gh CLI session; data dir %APPDATA%\oh-my-tools (existing config.toml and index.db with 478 capabilities), commit 5622888 + spec/plan rev 2.
- Tested revision: `local:224c7269661a1a416b5efcdb6eafb9c2ab555ca82d954bab8021d2a5b934dd3b`
- Timestamp: `2026-12-10T01:47:22+00:00`
- Observations: exit=0; 10 s. Existing setup detected, current choices offered as defaults. gh session reused without asking for a token; screen says oh-my-tools only makes read requests; write scopes (gist, repo) detected and noted. Questions in plain language with recommended defaults (sign-in, sources owned+starred, toolkits none, forks when_ahead); config.toml written and readable; regex scan for ghp_/gho_/ghu_/ghs_/github_pat_ in output and config.toml: 0 hits. Sync after setup: incremental, 1 repository changed (1 own) in 8.0 s; catalog 478 capabilities; GitHub 2 API calls (2 GraphQL points); no AI model used.
- Evidence refs: none
- Limitations: Re-run on an already configured data dir, so the sync was incremental (1 repository), not a cold first sync; the cold first sync (193 repositories, 105.4 s) was observed in the previous run of this check. The existing data dir was not wiped to avoid deleting the author's catalog.

## EV-096 — passed

- Ticket: `TK-014`
- Acceptance: `AC-044`, `AC-045`
- Procedure: `npx vitest run packages/core/test/source-adapter.test.ts packages/core/test/generality.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network.
- Tested revision: `local:2e2a7d24d87919acad2077b12b002fd1f65bdbab2f1d717f3492483a4658340e`
- Timestamp: `2026-12-10T01:47:31+00:00`
- Observations: exit=0; 1.22s
- Evidence refs: none
- Limitations: none recorded

## EV-097 — stale

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Fix FD-018: assertSafeOut refusal/acceptance tests (mutation-checked: dropping the sep suffix or the guard fails 1-2 tests).
- Tested revision: `local:9326949cd1e64e6563ff6e5b3578293b1ad427855fd945136775b40abbe6ce0b`
- Timestamp: `2026-12-10T02:09:44+00:00`
- Observations: exit=0; 1.07s
- Evidence refs: none
- Limitations: Evidence invalidated because an input changed.

## EV-098 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx <scratch>/check-golden.ts: loadGolden('eval/local/golden.toml') with the repository parser, then asserts >=60 queries, both pt and en, none share in [0.25, 0.35], no TODO marker. Every expected id was checked against the live catalog (AppData/Roaming/oh-my-tools/index.db, 478 capabilities) before writing.`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1; real catalog synced, no network during the check.
- Tested revision: `local:3f9a6b6b5587a97d717ddf79c4e63b53a917a7e96056d6783b83eae50daa292a`
- Timestamp: `2026-12-10T02:09:50+00:00`
- Observations: {"queries":81,"pt":43,"en":38,"none":24,"noneShare":0.296,"todo":false,"ok":true}. Labels written by the executor (spec rev 2); 57 positive queries rephrased as a user would ask, many with several acceptable ids; covers dev-toolkit (toolkit skills/kits), owned and starred; 3 near-domain none queries.
- Evidence refs: none
- Limitations: Relevance labels are the executor's judgement; the author may revise them. The file is git-ignored (eval/local/), so it is not in the commit.

## EV-099 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Fix FD-018: assertSafeOut refusal/acceptance tests (mutation-checked: dropping the sep suffix or the guard fails 1-2 tests). Rerun after LF normalization of the test file.
- Tested revision: `local:ed1becb4ae175bed40df79663a16e6c0af9042e5eb7f9b2d4d706cf88fbcc410`
- Timestamp: `2026-12-10T02:11:28+00:00`
- Observations: exit=0; 1.1s
- Evidence refs: none
- Limitations: none recorded

## EV-100 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1. Rerun after TK-007 FD-018 test change invalidated EV-078.
- Tested revision: `local:399f88d8be797d671d940e8cc4982167950e5856b8c3528d3dd1ba57a6614262`
- Timestamp: `2026-12-10T02:12:57+00:00`
- Observations: exit=0; 78.11s
- Evidence refs: none
- Limitations: none recorded

## EV-101 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Fix FD-018: assertSafeOut refusal/acceptance tests (mutation-checked: dropping the sep suffix or the guard fails 1-2 tests). Rerun after LF normalization of the test file.
- Tested revision: `local:54229309f51cf4a9fedad773190bba32137046f0069969b9a6d380e9c0de2ef7`
- Timestamp: `2026-12-10T23:01:53+00:00`
- Observations: exit=0; 1.04s
- Evidence refs: none
- Limitations: none recorded

## EV-102 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:b76d51c0d20a1e85eb81f202ddf3e7f342ffa608b97e6cc687aee07769a4dffc`
- Timestamp: `2026-12-10T23:03:28+00:00`
- Observations: exit=0; 77.99s
- Evidence refs: none
- Limitations: none recorded

## EV-103 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:6b0bf7556944a8ed0e7b3c1ed5a803db170406ccb56f8c64876206901cea4580`
- Timestamp: `2026-12-10T23:03:31+00:00`
- Observations: exit=0; 1.48s
- Evidence refs: none
- Limitations: none recorded

## EV-104 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx C:/Users/gabri/AppData/Local/Temp/claude/s/123475896884/scratchpad/check-golden.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:83ecade9e980dde35f2fdd092d8ac3d2df81c3ecb424d149f1f2e7a8554a79c3`
- Timestamp: `2026-12-10T23:03:33+00:00`
- Observations: exit=0; 0.85s
- Evidence refs: none
- Limitations: none recorded

## EV-105 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:6d51329b2bd4e48773608dba0a8707cf0d537f0273ecfc2db1bfb96ff49cfc75`
- Timestamp: `2026-12-10T23:04:50+00:00`
- Observations: exit=0; 76.34s
- Evidence refs: none
- Limitations: none recorded

## EV-106 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:eb2121ff8206da05da587a9096e6f0335973e63e05274fc72ca2ac304e9d141a`
- Timestamp: `2026-12-10T23:05:05+00:00`
- Observations: exit=0; 13.75s
- Evidence refs: none
- Limitations: none recorded

## EV-107 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:09409464ca728724ac4f2c314edb4595f6fe49148e362b592015bc0595a05ebe`
- Timestamp: `2026-12-10T23:05:11+00:00`
- Observations: exit=0; 5.0s
- Evidence refs: none
- Limitations: none recorded

## EV-108 — passed

- Ticket: `TK-015`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts`
- Execution: `executed`
- Environment: OS=Windows-11-10.0.26300-SP0; Python=3.14.2
- Tested revision: `local:2990aba92136dda28baeae481ecf96780343fd920518621021e8f1043c3c87a5`
- Timestamp: `2026-12-10T23:05:18+00:00`
- Observations: exit=0; 1.29s
- Evidence refs: none
- Limitations: none recorded

## EV-109 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:6d51329b2bd4e48773608dba0a8707cf0d537f0273ecfc2db1bfb96ff49cfc75`
- Timestamp: `2026-12-10T23:05:52+00:00`
- Observations: exit=0; 76.39s
- Evidence refs: none
- Limitations: none recorded

## EV-110 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:eb2121ff8206da05da587a9096e6f0335973e63e05274fc72ca2ac304e9d141a`
- Timestamp: `2026-12-10T23:06:07+00:00`
- Observations: exit=0; 13.76s
- Evidence refs: none
- Limitations: none recorded

## EV-111 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro 10.0.26300, Node v25.2.1, Git Bash; no network. Re-run after TK-015 touched shared files (core index exports, CLI registry/run, eval dir).
- Tested revision: `local:09409464ca728724ac4f2c314edb4595f6fe49148e362b592015bc0595a05ebe`
- Timestamp: `2026-12-10T23:06:13+00:00`
- Observations: exit=0; 4.96s
- Evidence refs: none
- Limitations: none recorded

## EV-112 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:0d1a45f7d5cd78e98ba37ed626a0be1c7db5248f3f1eb3da0ea4f036db517f2f`
- Timestamp: `2026-12-10T23:49:01+00:00`
- Observations: exit=0; 78.02s
- Evidence refs: none
- Limitations: none recorded

## EV-113 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:ab8b0fb56e7f4c5b39ae32085e066f4d42b3ecce33927c96eff168fe24348a7c`
- Timestamp: `2026-12-10T23:49:40+00:00`
- Observations: exit=0; 38.42s
- Evidence refs: none
- Limitations: none recorded

## EV-114 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:f4548d330b83878a5d25c4f0b67885835bc72343f1deaa02db5daa16b7e47798`
- Timestamp: `2026-12-10T23:50:02+00:00`
- Observations: exit=0; 1.54s
- Evidence refs: none
- Limitations: none recorded

## EV-115 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:639278a9e2c4150366edeca0d218d2ad1a5fabb8600e907b49daca9ca20950e0`
- Timestamp: `2026-12-10T23:50:04+00:00`
- Observations: exit=0; 1.03s
- Evidence refs: none
- Limitations: none recorded

## EV-116 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:337944592d18fb7970a5cbb4451635940f9850fac558e0151da1798300c40e53`
- Timestamp: `2026-12-10T23:51:21+00:00`
- Observations: exit=0; 76.42s
- Evidence refs: none
- Limitations: none recorded

## EV-117 — passed

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:7aafb644dcab0078fac41f7e5995b5b55417827833def8cc8f84e60688d7354a`
- Timestamp: `2026-12-10T23:52:36+00:00`
- Observations: exit=0; 73.4s
- Evidence refs: none
- Limitations: none recorded

## EV-118 — passed

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:7d3a13eab18f58f8bff14364e23bfa03799682571e103b8f25ed4722fe07c1c3`
- Timestamp: `2026-12-10T23:53:51+00:00`
- Observations: exit=0; 74.74s
- Evidence refs: none
- Limitations: none recorded

## EV-119 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:d0af065d7d698a903f05661c5471656f335807d227303e32f917186462bedff9`
- Timestamp: `2026-12-10T23:54:06+00:00`
- Observations: exit=0; 13.86s
- Evidence refs: none
- Limitations: none recorded

## EV-120 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:b761c3a664f80a6d8f66388053f416396f610127812e3be8d8680a23a5efd6bc`
- Timestamp: `2026-12-10T23:54:14+00:00`
- Observations: exit=0; 6.17s
- Evidence refs: none
- Limitations: none recorded

## EV-121 — passed

- Ticket: `TK-015`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:0050603566ffdea2806fe8a81f82ab559b43a41fcb3c8d3d48f487a9373e0390`
- Timestamp: `2026-12-10T23:54:16+00:00`
- Observations: exit=0; 1.46s
- Evidence refs: none
- Limitations: none recorded

## EV-122 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`
- Procedure: `Manual, authorized by the author on 2026-12-10: npx tsx packages/cli/src/bin.ts init --yes with the real gh session on Windows, through the first real sync`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, real GitHub (gh session)
- Tested revision: `local:568918e9836017410c4b62253b1ad671a5d75bb40087f30d85c4a5a2036c6aef`
- Timestamp: `2026-12-11T00:48:55+00:00`
- Observations: exit=0; 87 s. Existing setup detected, current choices offered as defaults. gh session reused without asking for a token; screen says oh-my-tools only makes read requests; write scopes (gist, repo) noted. Plain-language questions with recommended defaults; config.toml written. Regex scan for ghp_/gho_/ghu_/ghs_/ghr_/github_pat_ in output and config.toml: 0 hits. Sync: 193 repositories (40 own, 153 starred) in 85.1 s; catalog 479 capabilities; 23 API calls (15 GraphQL points); no AI model used. Embeddings model already installed, so --yes asked nothing about the download.
- Evidence refs: none
- Limitations: none recorded

## EV-123 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:69f71b5ab09eba336739dee80d22fbe95c93410ff3027e5ea1b5230c5db22777`
- Timestamp: `2026-12-11T00:50:28+00:00`
- Observations: exit=0; 78.06s
- Evidence refs: none
- Limitations: none recorded

## EV-124 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:ab8b0fb56e7f4c5b39ae32085e066f4d42b3ecce33927c96eff168fe24348a7c`
- Timestamp: `2026-12-11T00:51:07+00:00`
- Observations: exit=0; 38.42s
- Evidence refs: none
- Limitations: none recorded

## EV-125 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:75fe53590367a49c8250fff8cd7350250fb82c6804bad5cd3bc3e66ed0e50d98`
- Timestamp: `2026-12-11T00:51:10+00:00`
- Observations: exit=0; 1.58s
- Evidence refs: none
- Limitations: none recorded

## EV-126 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:639278a9e2c4150366edeca0d218d2ad1a5fabb8600e907b49daca9ca20950e0`
- Timestamp: `2026-12-11T00:51:12+00:00`
- Observations: exit=0; 1.05s
- Evidence refs: none
- Limitations: none recorded

## EV-127 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx C:/Users/gabri/AppData/Local/Temp/claude/s/123475896884/scratchpad/check-golden.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:83ecade9e980dde35f2fdd092d8ac3d2df81c3ecb424d149f1f2e7a8554a79c3`
- Timestamp: `2026-12-11T00:51:14+00:00`
- Observations: exit=0; 0.83s
- Evidence refs: none
- Limitations: none recorded

## EV-128 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:337944592d18fb7970a5cbb4451635940f9850fac558e0151da1798300c40e53`
- Timestamp: `2026-12-11T00:52:31+00:00`
- Observations: exit=0; 76.42s
- Evidence refs: none
- Limitations: none recorded

## EV-129 — passed

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:7aafb644dcab0078fac41f7e5995b5b55417827833def8cc8f84e60688d7354a`
- Timestamp: `2026-12-11T00:53:46+00:00`
- Observations: exit=0; 73.43s
- Evidence refs: none
- Limitations: none recorded

## EV-130 — passed

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:7d3a13eab18f58f8bff14364e23bfa03799682571e103b8f25ed4722fe07c1c3`
- Timestamp: `2026-12-11T00:55:01+00:00`
- Observations: exit=0; 74.64s
- Evidence refs: none
- Limitations: none recorded

## EV-131 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:d0af065d7d698a903f05661c5471656f335807d227303e32f917186462bedff9`
- Timestamp: `2026-12-11T00:55:16+00:00`
- Observations: exit=0; 13.79s
- Evidence refs: none
- Limitations: none recorded

## EV-132 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:b761c3a664f80a6d8f66388053f416396f610127812e3be8d8680a23a5efd6bc`
- Timestamp: `2026-12-11T00:55:23+00:00`
- Observations: exit=0; 6.05s
- Evidence refs: none
- Limitations: none recorded

## EV-133 — passed

- Ticket: `TK-015`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:0050603566ffdea2806fe8a81f82ab559b43a41fcb3c8d3d48f487a9373e0390`
- Timestamp: `2026-12-11T00:55:26+00:00`
- Observations: exit=0; 1.39s
- Evidence refs: none
- Limitations: none recorded

## EV-134 — passed

- Ticket: `TK-016`
- Acceptance: `AC-012`, `AC-013`, `AC-017`
- Procedure: `npx vitest run packages/core/test/find-hybrid.test.ts packages/core/test/find.test.ts packages/cli/test/init.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, local; no network in tests.
- Tested revision: `local:19f3d31eb3b9ce7a534d60b92af1ce73841ad0a9227087e27cba560f368b8728`
- Timestamp: `2026-12-11T00:55:41+00:00`
- Observations: exit=0; 6.11s
- Evidence refs: none
- Limitations: none recorded

## EV-135 — passed

- Ticket: `TK-016`
- Acceptance: `AC-013`
- Procedure: `npm run eval:local`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author golden set (git-ignored, 81 queries) over the real catalog, real blink-multilingual-64M-int8 model
- Tested revision: `local:f96b458771c154f257315c7dd67f6a93cf0bfefaaf665b01145516f8ea855046`
- Timestamp: `2026-12-11T00:55:43+00:00`
- Observations: exit=0; 1.32s
- Evidence refs: none
- Limitations: none recorded

## EV-136 — passed

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npx vitest run packages/cli/test/parity.test.ts packages/core/test/library-errors.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, local; no network in tests.
- Tested revision: `local:686812f95350efaeb0867745dfb09102b58be14256ac4ce0703aa6c7175fd982`
- Timestamp: `2026-12-11T00:55:46+00:00`
- Observations: exit=0; 1.48s
- Evidence refs: none
- Limitations: none recorded

## EV-137 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:018ff19bf888d50bd8074c574c7c61ef814527ea43309e86c4578bdbb47b83ba`
- Timestamp: `2026-12-11T01:16:13+00:00`
- Observations: exit=0; 44.63s
- Evidence refs: none
- Limitations: none recorded

## EV-138 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1; re-run after the client throttling fix (FD-020).
- Tested revision: `local:c74ac5ddf4f4a12f7ad3aea202d50cf4c8d48de995d42088e973031bc4921ea2`
- Timestamp: `2026-12-11T01:16:42+00:00`
- Observations: exit=0; 1.98s
- Evidence refs: none
- Limitations: none recorded

## EV-139 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`
- Procedure: `Manual, authorized by the author (2026-12-10): npx tsx packages/cli/src/bin.ts auth status with the real gh session on Windows (one GET /user)`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1, real GitHub
- Tested revision: `local:5022d19d3dd8bfaecd0ad73298e9c59f2cd28afd1064b3f1ae521676bdf45808`
- Timestamp: `2026-12-11T01:16:49+00:00`
- Observations: exit=0. Account VIDORETTO via gh session; read-only statement shown; write scopes (gist, repo) warned with read-only token instructions. Token regex scan of output: 0 hits.
- Evidence refs: none
- Limitations: none recorded

## EV-140 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1, real GitHub API (author account, read-only), authorized; re-run after client throttling fix FD-020/FD-013
- Tested revision: `local:ee58dc9bbdd558939f740a44f491a31e8b59ee5310f0d348be3340017e8d7f66`
- Timestamp: `2026-12-11T01:19:19+00:00`
- Observations: exit=0; 143.76s
- Evidence refs: none
- Limitations: none recorded

## EV-141 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Windows 11 Pro; re-run after S1 re-measurement 2026-12-10
- Tested revision: `local:6f0ced0db43a8eaec7404e6ddb6239f0c7abc0b987010e1b50465b1c4941f406`
- Timestamp: `2026-12-11T01:19:31+00:00`
- Observations: exit=0; 0.13s
- Evidence refs: none
- Limitations: none recorded

## EV-142 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:5f958f44f5828e95177e052a69fb84218e8187d5c460c2734283eaac7e624c3d`
- Timestamp: `2026-12-11T01:19:41+00:00`
- Observations: exit=0; 8.9s
- Evidence refs: none
- Limitations: none recorded

## EV-143 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:a7dcc873a40fd9da61b683595f20cde129fb70d6c76f1817fec658bbff928e46`
- Timestamp: `2026-12-11T01:19:43+00:00`
- Observations: exit=0; 1.13s
- Evidence refs: none
- Limitations: none recorded

## EV-144 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx C:/Users/gabri/AppData/Local/Temp/claude/s/123475896884/scratchpad/check-golden.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:72ab05ca0a4b0f8666a23b5bd5ca20624b9ffffe3b78b129e7a9829ef452e42d`
- Timestamp: `2026-12-11T01:19:45+00:00`
- Observations: exit=0; 0.83s
- Evidence refs: none
- Limitations: none recorded

## EV-145 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:e442c09e1ad1709d0572b71ba429a01e780b41aeada64deb17a744bd3cfd7bc5`
- Timestamp: `2026-12-11T01:20:01+00:00`
- Observations: exit=0; 14.12s
- Evidence refs: none
- Limitations: none recorded

## EV-146 — passed

- Ticket: `TK-009`
- Acceptance: `AC-009`, `AC-010`, `AC-025`, `AC-044`
- Procedure: `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:bbd1af2521e8b4abe4f4a3b9e21fd2c6c91d0672069f5d403ac7fe6cb625f00e`
- Timestamp: `2026-12-11T01:20:14+00:00`
- Observations: exit=0; 12.55s
- Evidence refs: none
- Limitations: none recorded

## EV-147 — passed

- Ticket: `TK-010`
- Acceptance: `AC-028`, `AC-029`, `AC-030`
- Procedure: `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:cacd50d857a0887e68b2d10e65d43fe81bc65398dd8ccf79e350d3079e0a0141`
- Timestamp: `2026-12-11T01:20:58+00:00`
- Observations: exit=0; 42.89s
- Evidence refs: none
- Limitations: none recorded

## EV-148 — passed

- Ticket: `TK-011`
- Acceptance: `AC-033`, `AC-034`, `AC-035`
- Procedure: `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:deb8a809489a307b7c488097db4fdd483ef0d5be260889913c802cd5735f1a34`
- Timestamp: `2026-12-11T01:21:03+00:00`
- Observations: exit=0; 3.32s
- Evidence refs: none
- Limitations: none recorded

## EV-149 — passed

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:48eccfbd8381fff1dad4a4165524168e6f0d526a7b7a36b25f0e9d2b2723206c`
- Timestamp: `2026-12-11T01:21:23+00:00`
- Observations: exit=0; 8.91s
- Evidence refs: none
- Limitations: none recorded

## EV-150 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:173cd1ded31cd9468895e781f7543825e40c553421507b19021b8752ddad7b1d`
- Timestamp: `2026-12-11T01:21:26+00:00`
- Observations: exit=0; 1.63s
- Evidence refs: none
- Limitations: none recorded

## EV-151 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`, `AC-004`, `AC-005`, `AC-006`
- Procedure: `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:ac360f0d7c97248f74b9cb48cb373d04376cb768bc0c2bd530950ffae0b1e11e`
- Timestamp: `2026-12-11T01:21:31+00:00`
- Observations: exit=0; 3.4s
- Evidence refs: none
- Limitations: none recorded

## EV-152 — passed

- Ticket: `TK-015`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:0050603566ffdea2806fe8a81f82ab559b43a41fcb3c8d3d48f487a9373e0390`
- Timestamp: `2026-12-11T01:21:33+00:00`
- Observations: exit=0; 1.42s
- Evidence refs: none
- Limitations: none recorded

## EV-153 — passed

- Ticket: `TK-013`
- Acceptance: `AC-001`, `AC-003`
- Procedure: `Manual, authorized by the author on 2026-12-10: npx tsx packages/cli/src/bin.ts init --yes with the real gh session on Windows, through the first real sync (re-run after FD-024 helper extraction)`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, real GitHub (gh session)
- Tested revision: `local:b283ce6d0b4b7a28b6273c002ec5ffe2b78be5425072a568fecbfa21a9edc8b7`
- Timestamp: `2026-12-11T01:21:49+00:00`
- Observations: exit=0; 2 s. Existing setup detected, defaults offered; gh session reused without asking for a token; read-only statement and write-scope note shown; plain-language questions with recommended defaults; config.toml written. Token regex scan of output and config.toml: 0 hits. Sync: nothing changed (0.6 s), 479 capabilities, 1 API call (1 GraphQL point), no AI model. Model already installed: --yes asked nothing about the download.
- Evidence refs: none
- Limitations: none recorded

## EV-154 — passed

- Ticket: `TK-016`
- Acceptance: `AC-012`, `AC-013`, `AC-017`
- Procedure: `npx vitest run packages/core/test/find-hybrid.test.ts packages/core/test/find.test.ts packages/cli/test/init.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:98df1e40e034315f9967f5d5ff5ce124036455a7c744d012513ddffbe0bfd2bf`
- Timestamp: `2026-12-11T01:21:54+00:00`
- Observations: exit=0; 3.43s
- Evidence refs: none
- Limitations: none recorded

## EV-155 — passed

- Ticket: `TK-016`
- Acceptance: `AC-013`
- Procedure: `npm run eval:local`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:d4ca901b2c8d616ff27bdb503c1be25bfa448ff8298735ecb8b4eedbc4616c51`
- Timestamp: `2026-12-11T01:21:56+00:00`
- Observations: exit=0; 1.36s
- Evidence refs: none
- Limitations: none recorded

## EV-156 — passed

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npx vitest run packages/cli/test/parity.test.ts packages/core/test/library-errors.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:686812f95350efaeb0867745dfb09102b58be14256ac4ce0703aa6c7175fd982`
- Timestamp: `2026-12-11T01:21:59+00:00`
- Observations: exit=0; 1.51s
- Evidence refs: none
- Limitations: none recorded

## EV-157 — partial

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npm run bench`
- Execution: `executed`
- Environment: AMD Ryzen 7 7800X3D, 31 GiB, Windows 11 Pro, Node v25.2.1; synthetic 2k repos / 5k capabilities, shipped client (throttling fix FD-020)
- Tested revision: `local:86eac5ce6308f9c82e81cb173ab44581df011c96250871dc87739c36c36f147c`
- Timestamp: `2026-12-11T01:25:02+00:00`
- Observations: exit=0; 175.31s
- Evidence refs: none
- Limitations: Observed inputs changed during execution; rerun against stable inputs

## EV-158 — passed

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npm run bench`
- Execution: `executed`
- Environment: AMD Ryzen 7 7800X3D, 31 GiB, Windows 11 Pro, Node v25.2.1; synthetic 2k repos / 5k capabilities, shipped client (throttling fix FD-020). Report regenerated at docs/spikes/bench-F1.md.
- Tested revision: `local:92f85591c21980c49fbabb83253abb2029264da12a40e47c6232cccf8ef53f5d`
- Timestamp: `2026-12-11T01:28:06+00:00`
- Observations: exit=0; 176.38s
- Evidence refs: none
- Limitations: none recorded

## EV-159 — passed

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npx vitest run packages/cli/test/parity.test.ts packages/core/test/library-errors.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:686812f95350efaeb0867745dfb09102b58be14256ac4ce0703aa6c7175fd982`
- Timestamp: `2026-12-11T01:28:09+00:00`
- Observations: exit=0; 1.6s
- Evidence refs: none
- Limitations: none recorded

## EV-160 — passed

- Ticket: `TK-017`
- Acceptance: `AC-042`, `AC-043`
- Procedure: `npm run bench`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:92f85591c21980c49fbabb83253abb2029264da12a40e47c6232cccf8ef53f5d`
- Timestamp: `2026-12-11T01:31:07+00:00`
- Observations: exit=0; 176.6s
- Evidence refs: none
- Limitations: none recorded

## EV-161 — passed

- Ticket: `TK-018`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `npx tsx packages/cli/src/bin.ts eval --golden eval/local/golden.toml --min-recall5 0.75 --json`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author golden set (git-ignored, 81 queries) over the live catalog (479 capabilities), real model
- Tested revision: `local:9f4e0352ecab6e902389f34da014493e09a61595c5d6e8289e98f797eac361f7`
- Timestamp: `2026-12-11T01:55:05+00:00`
- Observations: exit=0; 1.73s
- Evidence refs: none
- Limitations: none recorded

## EV-162 — passed

- Ticket: `TK-018`
- Acceptance: `AC-039`, `AC-040`
- Procedure: `GitHub Actions CI run 48693583454 on PR #1, commit a9aa0d1: npm ci + npm run check on ubuntu-latest and windows-latest, Node 24.x and 26.x`
- Execution: `executed`
- Environment: GitHub-hosted runners
- Tested revision: `local:f4bddbda795954d75f8d3f537790caac098978fe8f19615ef75d6f4d0cabcd4c`
- Timestamp: `2026-12-11T01:55:05+00:00`
- Observations: All 4 jobs success (previous run 48690916627 on bbe6efc failed only windows/Node 24 by timeout in sync-ratelimit tests; fixed in a9aa0d1). npm ci without native toolchain on both OSes (SC-006).
- Evidence refs: none
- Limitations: none recorded

## EV-163 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:63aee10c2550d58cdfdbe40b55c97347327cbf480570d82390a12c6e662e6ffa`
- Timestamp: `2026-12-12T12:44:16+00:00`
- Observations: exit=0; 44.96s
- Evidence refs: none
- Limitations: none recorded

## EV-164 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:ee58dc9bbdd558939f740a44f491a31e8b59ee5310f0d348be3340017e8d7f66`
- Timestamp: `2026-12-12T12:46:43+00:00`
- Observations: exit=0; 146.07s
- Evidence refs: none
- Limitations: none recorded

## EV-165 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:038171069a299a095e1f20c6dfb32ab8715754cace3c4281f533d1136446f2bb`
- Timestamp: `2026-12-12T12:46:45+00:00`
- Observations: exit=0; 0.12s
- Evidence refs: none
- Limitations: none recorded

## EV-166 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:c74ac5ddf4f4a12f7ad3aea202d50cf4c8d48de995d42088e973031bc4921ea2`
- Timestamp: `2026-12-12T12:46:48+00:00`
- Observations: exit=0; 2.01s
- Evidence refs: none
- Limitations: none recorded

## EV-167 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:1b67b7461eb74ea7007a3a977decb6d178328f69c3d5e679b8707c8003a76381`
- Timestamp: `2026-12-12T12:46:59+00:00`
- Observations: exit=0; 8.81s
- Evidence refs: none
- Limitations: none recorded

## EV-168 — passed

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:48eccfbd8381fff1dad4a4165524168e6f0d526a7b7a36b25f0e9d2b2723206c`
- Timestamp: `2026-12-12T12:47:09+00:00`
- Observations: exit=0; 8.69s
- Evidence refs: none
- Limitations: none recorded

## EV-169 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:ee58dc9bbdd558939f740a44f491a31e8b59ee5310f0d348be3340017e8d7f66`
- Timestamp: `2026-12-12T12:49:55+00:00`
- Observations: exit=0; 155.65s
- Evidence refs: none
- Limitations: none recorded

## EV-170 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after TK-016 and parallel workers changed shared files.
- Tested revision: `local:03974a5120582675f3c736b4ad0211566c4376632ab1d6a438d83cdac37e2e5e`
- Timestamp: `2026-12-12T12:49:56+00:00`
- Observations: exit=0; 0.13s
- Evidence refs: none
- Limitations: none recorded

## EV-171 — passed

- Ticket: `TK-008`
- Acceptance: `AC-022`
- Procedure: `npm run typecheck; npx vitest run (57 files, 671 tests); npm run eval:local (0.86/0.75/0.96); real omt sync (incremental, 8 calls, 10.5 s) and omt sync --full (10 calls, 52 s, 488 capabilities) with the new GitHub client.`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author's real GitHub account (read-only)
- Tested revision: `local:d0b826f8598ea4df265a4739155a197a7031c59c0d66431f87fb4338cf0c1313`
- Timestamp: `2026-12-12T15:06:44+00:00`
- Observations: Follow-up to F1 findings FD-008, FD-011, FD-015, FD-025.
- Evidence refs: none
- Limitations: none recorded

## EV-172 — passed

- Ticket: `TK-014`
- Acceptance: `AC-045`
- Procedure: `npm run typecheck; npx vitest run (57 files, 671 tests); npm run eval:local (0.86/0.75/0.96); real omt sync (incremental, 8 calls, 10.5 s) and omt sync --full (10 calls, 52 s, 488 capabilities) with the new GitHub client.`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author's real GitHub account (read-only)
- Tested revision: `local:d0b826f8598ea4df265a4739155a197a7031c59c0d66431f87fb4338cf0c1313`
- Timestamp: `2026-12-12T15:06:45+00:00`
- Observations: Follow-up to F1 findings FD-008, FD-011, FD-015, FD-025.
- Evidence refs: none
- Limitations: none recorded
