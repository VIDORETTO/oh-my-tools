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

## EV-002 — not_run

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `GitHub Actions .github/workflows/ci.yml: npm ci && npm run check on ubuntu-latest/windows-latest x Node 24.x/26.x (FR-029, SC-006)`
- Execution: `observed_only`
- Environment: OS=Windows-11-10.0.26300-SP0; Python=3.14.2
- Tested revision: `local:0ed312deb5dbadbfb0e3e8b0f622630efaf389316f6ccf5582fbc40e5212c634`
- Timestamp: `2026-12-07T23:52:07+00:00`
- Observations: Local run on Node 25.2.1 only; Node 24.x and 26.x untested locally.
- Evidence refs: none
- Limitations: Remote GitHub repository does not exist yet (author creates it); no push allowed. Workflow written but never observed running.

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

## EV-005 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`
- Procedure: `Manual, authorized by the author: npx omt auth status with the real gh session on Windows (one GET /user)`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1, gh authenticated
- Tested revision: `local:dabef774faadd4d41722548b16ff6ef8d5c10a19ddfbae210aeb2278fdcbf1b7`
- Timestamp: `2026-12-08T00:24:13+00:00`
- Observations: Exit 0. Showed the author's account, credential source 'GitHub CLI (gh) session', read-only notice, and write-scope warning listing gist, repo. No token in the output.
- Evidence refs: none
- Limitations: AC-002 (real OS vault write) not exercised manually; covered with a fake keyring only.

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

## EV-008 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; plan asks >=24.15), gh authenticated (keyring), real GitHub account of the author, read-only, authorized by the author
- Tested revision: `local:9762d6793773f72a3aae60a1f665fb014043b46d3ab50a526121e6c7d88846ce`
- Timestamp: `2026-12-08T00:53:13+00:00`
- Observations: exit=0; 164.07s
- Evidence refs: none
- Limitations: none recorded

## EV-009 — passed

- Ticket: `TK-002`
- Acceptance: `AC-011`, `AC-020`
- Procedure: `python -c "import subprocess,glob,re,sys; subprocess.run(['git','check-ignore','fixtures/recorded/private/x'],check=True); hits=[f for f in glob.glob('fixtures/**/*.json',recursive=True) if re.search(r'ghp_|gho_|github_pat_',open(f,encoding='utf8').read())]; print('token hits:',hits); adr=open('docs/adr/ADR-004-sync-incremental.md',encoding='utf8').read(); ok='Status:** Decidido' in adr; print('ADR-004 decided:',ok); print('queries:',sorted(glob.glob('packages/source-github/src/queries/*.ts'))); sys.exit(1 if hits or not ok else 0)"`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Python 3.14, git; offline (no GitHub calls)
- Tested revision: `local:5d12e65bd1688357425a073c0240e4b5b21ee8a4af709030c11f557044980134`
- Timestamp: `2026-12-08T00:54:34+00:00`
- Observations: exit=0; 0.11s
- Evidence refs: none
- Limitations: none recorded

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

## EV-025 — passed

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx vitest run packages/core/test/golden.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); smol-toml 1.9.1; fictional catalog fixture only, no network, no author data
- Tested revision: `local:655e25774f088593129003c3c6689b90f76dd7beeeb1e72773fc630b07229e93`
- Timestamp: `2026-12-08T02:19:06+00:00`
- Observations: exit=0; 1.09s
- Evidence refs: none
- Limitations: none recorded

## EV-026 — not_run

- Ticket: `TK-007`
- Acceptance: `AC-041`
- Procedure: `npx tsx scripts/golden/draft.ts --out eval/local/golden.draft.toml (real catalog) + author review: eval/local/golden.toml with >= 60 confirmed queries, PT and EN, ~30% none`
- Execution: `observed_only`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1
- Tested revision: `local:92295c20c2005222884aeab8c78644214a4b039684552e72619255611836b127`
- Timestamp: `2026-12-08T02:19:13+00:00`
- Observations: Draft script validated end to end against the fictional catalog only (21 queries, 6 none, refuses versioned output paths).
- Evidence refs: none
- Limitations: Not executed: needs the author's real catalog (no omt sync with the real account authorized in this session) and labels that only the author can decide (FR-024, SC-007).

## EV-027 — passed

- Ticket: `TK-001`
- Acceptance: `AC-043`
- Procedure: `npm install && npm run check`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:d88201b833b4c33dadb9ac1b5712f13c26ebbe357d68bf8431e9540b1c58b35c`
- Timestamp: `2026-12-08T02:38:58+00:00`
- Observations: exit=0; 77.93s
- Evidence refs: none
- Limitations: none recorded

## EV-028 — passed

- Ticket: `TK-003`
- Acceptance: `AC-001`, `AC-002`, `AC-046`
- Procedure: `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:d56aa7a617386c2fd7046e5b89f5c4af42713afb39c7157eb26ec42b22fc4f74`
- Timestamp: `2026-12-08T02:39:01+00:00`
- Observations: exit=0; 2.25s
- Evidence refs: none
- Limitations: none recorded

## EV-029 — passed

- Ticket: `TK-004`
- Acceptance: `AC-007`, `AC-008`, `AC-011`
- Procedure: `npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:7de216a13feab59bda4817a80652e2b848a6967a2d693eba03ec2e90b8b2372d`
- Timestamp: `2026-12-08T02:39:40+00:00`
- Observations: exit=0; 38.4s
- Evidence refs: none
- Limitations: none recorded

## EV-030 — passed

- Ticket: `TK-005`
- Acceptance: `AC-036`, `AC-037`, `AC-038`
- Procedure: `npx vitest run packages/core/test/extract/sanitize.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:ae90317efc454c2cd36ff366304df0d98cdc2c9203b4f63965af882fa76ae8f3`
- Timestamp: `2026-12-08T02:40:19+00:00`
- Observations: exit=0; 38.4s
- Evidence refs: none
- Limitations: none recorded

## EV-031 — passed

- Ticket: `TK-006`
- Acceptance: `AC-012`, `AC-014`, `AC-015`, `AC-016`, `AC-018`, `AC-019`, `AC-037`
- Procedure: `npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub/fixtures only, no network; rerun after TK-008 (incremental sync, migration 004)
- Tested revision: `local:960267646559bafe2c837c4a319805e51b24de42030ad692417b136b3fa6432f`
- Timestamp: `2026-12-08T02:40:21+00:00`
- Observations: exit=0; 1.48s
- Evidence refs: none
- Limitations: none recorded

## EV-032 — passed

- Ticket: `TK-008`
- Acceptance: `AC-020`, `AC-021`, `AC-022`, `AC-023`, `AC-024`, `AC-026`, `AC-027`, `AC-031`, `AC-032`
- Procedure: `npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro 10.0.26300, Node v25.2.1 (non-LTS; vitest EBADENGINE, node:sqlite ExperimentalWarning); FakeGitHub only, no network. Rename/transfer/archive/README of a starred repo are seen by the daily full reconciliation (ADR-004 consequences; tests move the injected clock 24h); show() here is the minimal alias-resolving lookup, levels come with TK-011
- Tested revision: `local:73d7d8c7ec1ab503ac4dea9532c7a1b696122d96b011e560fd7791ea86aae412`
- Timestamp: `2026-12-08T02:41:45+00:00`
- Observations: exit=0; 76.67s
- Evidence refs: none
- Limitations: none recorded
