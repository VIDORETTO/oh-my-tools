# Verification

<!-- GENERATED from evidence/*.json. Evidence records are canonical. -->

## EV-001 — passed

- Ticket: `TK-001`
- Acceptance: `AC-018`
- Procedure: `npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1
- Tested revision: `local:b71187b0a216e2e1252d428bd5055309fc1e499594d299d1b898d63ccf8afe12`
- Timestamp: `2026-12-11T02:14:48+00:00`
- Observations: exit=0; 9.04s
- Evidence refs: none
- Limitations: none recorded

## EV-002 — passed

- Ticket: `TK-001`
- Acceptance: `AC-018`
- Procedure: `npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 2 (TK-002..TK-005)
- Tested revision: `local:da12895d890f89c6fa3f7189a97f74e775b63fa870f45675eb4b06af3c848f01`
- Timestamp: `2026-12-11T02:24:59+00:00`
- Observations: exit=0; 8.97s
- Evidence refs: none
- Limitations: none recorded

## EV-003 — passed

- Ticket: `TK-002`
- Acceptance: `AC-001`, `AC-002`, `AC-003`, `AC-004`, `AC-005`
- Procedure: `npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 2 (TK-002..TK-005)
- Tested revision: `local:d8e1bebbaf058db48acbe417012f57b862d84219017423086852f4f48fb3fe61`
- Timestamp: `2026-12-11T02:25:02+00:00`
- Observations: exit=0; 2.69s
- Evidence refs: none
- Limitations: none recorded

## EV-004 — passed

- Ticket: `TK-003`
- Acceptance: `AC-006`, `AC-007`, `AC-008`, `AC-009`, `AC-010`, `AC-011`
- Procedure: `npx vitest run packages/core/test/preferences.test.ts packages/core/test/rerank.test.ts packages/cli/test/prefs.test.ts packages/core/test/find.test.ts packages/cli/test/parity.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 2 (TK-002..TK-005)
- Tested revision: `local:53850e6e2e1d2cd9fa378a6bf07d468611db306f8391936fce738cc456df5714`
- Timestamp: `2026-12-11T02:25:05+00:00`
- Observations: exit=0; 2.59s
- Evidence refs: none
- Limitations: none recorded

## EV-005 — passed

- Ticket: `TK-004`
- Acceptance: `AC-012`, `AC-013`, `AC-014`
- Procedure: `npx vitest run packages/core/test/feedback.test.ts packages/cli/test/note.test.ts packages/core/test/find.test.ts packages/core/test/find-hybrid.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 2 (TK-002..TK-005)
- Tested revision: `local:7b200be6a5e5537727a6388d3177c81e008fd584bf54324b80d865ce6bb24662`
- Timestamp: `2026-12-11T02:25:07+00:00`
- Observations: exit=0; 2.05s
- Evidence refs: none
- Limitations: none recorded

## EV-006 — passed

- Ticket: `TK-005`
- Acceptance: `AC-019`, `AC-020`, `AC-021`, `AC-022`, `AC-023`
- Procedure: `npx vitest run packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 2 (TK-002..TK-005)
- Tested revision: `local:9311b82dca778ad62c291f07a8e55ba4db3bc82479898891cff1bf49a5f02257`
- Timestamp: `2026-12-11T02:25:09+00:00`
- Observations: exit=0; 1.39s
- Evidence refs: none
- Limitations: none recorded

## EV-007 — passed

- Ticket: `TK-001`
- Acceptance: `AC-018`
- Procedure: `npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:da12895d890f89c6fa3f7189a97f74e775b63fa870f45675eb4b06af3c848f01`
- Timestamp: `2026-12-12T12:50:31+00:00`
- Observations: exit=0; 8.78s
- Evidence refs: none
- Limitations: none recorded

## EV-008 — passed

- Ticket: `TK-002`
- Acceptance: `AC-001`, `AC-002`, `AC-003`, `AC-004`, `AC-005`
- Procedure: `npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:e47fe674a7239f0f7a287f52e5995ccf05f77665251a7d1de47810357639f3fc`
- Timestamp: `2026-12-12T12:50:34+00:00`
- Observations: exit=0; 2.94s
- Evidence refs: none
- Limitations: none recorded

## EV-009 — passed

- Ticket: `TK-003`
- Acceptance: `AC-006`, `AC-007`, `AC-008`, `AC-009`, `AC-010`, `AC-011`
- Procedure: `npx vitest run packages/core/test/preferences.test.ts packages/core/test/rerank.test.ts packages/cli/test/prefs.test.ts packages/core/test/find.test.ts packages/cli/test/parity.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:53850e6e2e1d2cd9fa378a6bf07d468611db306f8391936fce738cc456df5714`
- Timestamp: `2026-12-12T12:50:37+00:00`
- Observations: exit=0; 2.52s
- Evidence refs: none
- Limitations: none recorded

## EV-010 — passed

- Ticket: `TK-004`
- Acceptance: `AC-012`, `AC-013`, `AC-014`
- Procedure: `npx vitest run packages/core/test/feedback.test.ts packages/cli/test/note.test.ts packages/core/test/find.test.ts packages/core/test/find-hybrid.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:7b200be6a5e5537727a6388d3177c81e008fd584bf54324b80d865ce6bb24662`
- Timestamp: `2026-12-12T12:50:40+00:00`
- Observations: exit=0; 2.07s
- Evidence refs: none
- Limitations: none recorded

## EV-011 — passed

- Ticket: `TK-005`
- Acceptance: `AC-019`, `AC-020`, `AC-021`, `AC-022`, `AC-023`
- Procedure: `npx vitest run packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:9c3f227fced554b8245244d7eefefe939048ce35d57ee34475f6e1b3f0a42a6e`
- Timestamp: `2026-12-12T12:50:42+00:00`
- Observations: exit=0; 1.49s
- Evidence refs: none
- Limitations: none recorded

## EV-012 — passed

- Ticket: `TK-006`
- Acceptance: `AC-004`, `AC-008`, `AC-010`, `AC-013`, `AC-015`, `AC-016`, `AC-017`
- Procedure: `npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts packages/cli/test/mcp-lazy-sync.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 3 (570 tests)
- Tested revision: `local:c91cf5b6f261b8ac6fec2af6fb4bf295a992951a9aee73cc05224e34061bd70c`
- Timestamp: `2026-12-12T12:50:59+00:00`
- Observations: exit=0; 11.63s
- Evidence refs: none
- Limitations: none recorded

## EV-013 — passed

- Ticket: `TK-007`
- Acceptance: `AC-019`, `AC-020`, `AC-021`, `AC-022`, `AC-023`
- Procedure: `npx vitest run packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 3 (570 tests)
- Tested revision: `local:ec82d8105ee89a7f5a5ff60ff9460d3cdfb3db1ad2a6c3fc9139dc2472400db8`
- Timestamp: `2026-12-12T12:51:01+00:00`
- Observations: exit=0; 1.46s
- Evidence refs: none
- Limitations: none recorded

## EV-014 — passed

- Ticket: `TK-008`
- Acceptance: `AC-024`
- Procedure: `npx vitest run packages/cli/test/doctor.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; integrated round 3 (570 tests)
- Tested revision: `local:c94a63dfb38abcea43766716e2551e4dcfb695e976bfb85c1cf8fcc1e4ccaec1`
- Timestamp: `2026-12-12T12:51:07+00:00`
- Observations: exit=0; 4.91s
- Evidence refs: none
- Limitations: none recorded

## EV-015 — passed

- Ticket: `TK-001`
- Acceptance: `AC-018`
- Procedure: `npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:da12895d890f89c6fa3f7189a97f74e775b63fa870f45675eb4b06af3c848f01`
- Timestamp: `2026-12-12T13:01:13+00:00`
- Observations: exit=0; 8.83s
- Evidence refs: none
- Limitations: none recorded

## EV-016 — passed

- Ticket: `TK-002`
- Acceptance: `AC-001`, `AC-002`, `AC-003`, `AC-004`, `AC-005`
- Procedure: `npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:e47fe674a7239f0f7a287f52e5995ccf05f77665251a7d1de47810357639f3fc`
- Timestamp: `2026-12-12T13:01:17+00:00`
- Observations: exit=0; 2.92s
- Evidence refs: none
- Limitations: none recorded

## EV-017 — passed

- Ticket: `TK-003`
- Acceptance: `AC-006`, `AC-007`, `AC-008`, `AC-009`, `AC-010`, `AC-011`
- Procedure: `npx vitest run packages/core/test/preferences.test.ts packages/core/test/rerank.test.ts packages/cli/test/prefs.test.ts packages/core/test/find.test.ts packages/cli/test/parity.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:53850e6e2e1d2cd9fa378a6bf07d468611db306f8391936fce738cc456df5714`
- Timestamp: `2026-12-12T13:01:20+00:00`
- Observations: exit=0; 2.49s
- Evidence refs: none
- Limitations: none recorded

## EV-018 — passed

- Ticket: `TK-004`
- Acceptance: `AC-012`, `AC-013`, `AC-014`
- Procedure: `npx vitest run packages/core/test/feedback.test.ts packages/cli/test/note.test.ts packages/core/test/find.test.ts packages/core/test/find-hybrid.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:7b200be6a5e5537727a6388d3177c81e008fd584bf54324b80d865ce6bb24662`
- Timestamp: `2026-12-12T13:01:23+00:00`
- Observations: exit=0; 1.85s
- Evidence refs: none
- Limitations: none recorded

## EV-019 — passed

- Ticket: `TK-005`
- Acceptance: `AC-019`, `AC-020`, `AC-021`, `AC-022`, `AC-023`
- Procedure: `npx vitest run packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:77751877a4ac96137bb06267de1104acdd72bea03c86bc63acd7883075ddded7`
- Timestamp: `2026-12-12T13:01:25+00:00`
- Observations: exit=0; 1.51s
- Evidence refs: none
- Limitations: none recorded

## EV-020 — passed

- Ticket: `TK-006`
- Acceptance: `AC-004`, `AC-008`, `AC-010`, `AC-013`, `AC-015`, `AC-016`, `AC-017`
- Procedure: `npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts packages/cli/test/mcp-lazy-sync.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:c91cf5b6f261b8ac6fec2af6fb4bf295a992951a9aee73cc05224e34061bd70c`
- Timestamp: `2026-12-12T13:01:37+00:00`
- Observations: exit=0; 11.88s
- Evidence refs: none
- Limitations: none recorded

## EV-021 — passed

- Ticket: `TK-007`
- Acceptance: `AC-019`, `AC-020`, `AC-021`, `AC-022`, `AC-023`
- Procedure: `npx vitest run packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:8a9d7b7849f131a51f1a0463620f3d4db6c5cfa229c34930a1a3827a466d43de`
- Timestamp: `2026-12-12T13:01:40+00:00`
- Observations: exit=0; 1.55s
- Evidence refs: none
- Limitations: none recorded

## EV-022 — passed

- Ticket: `TK-008`
- Acceptance: `AC-024`
- Procedure: `npx vitest run packages/cli/test/doctor.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:c94a63dfb38abcea43766716e2551e4dcfb695e976bfb85c1cf8fcc1e4ccaec1`
- Timestamp: `2026-12-12T13:01:45+00:00`
- Observations: exit=0; 4.92s
- Evidence refs: none
- Limitations: none recorded

## EV-023 — passed

- Ticket: `TK-009`
- Acceptance: `AC-025`, `AC-026`, `AC-027`
- Procedure: `npx vitest run packages/cli/test/hook.test.ts packages/harness/test packages/cli/test/install.test.ts`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1
- Tested revision: `local:8512b28a37ba07af159c03ce54cc466ba1eca6b5c4c36be29a94d7f72348cbea`
- Timestamp: `2026-12-12T13:01:50+00:00`
- Observations: exit=0; 4.01s
- Evidence refs: none
- Limitations: none recorded

## EV-024 — passed

- Ticket: `TK-010`
- Acceptance: `AC-019`, `AC-020`, `AC-024`
- Procedure: `Backed up and hashed real harness configs; omt install --all (real home); omt doctor (0 problems); asked each of 5 harnesses headless a tool question and a neutral one (MCP calls confirmed via suggested events); omt install claude-code --proactive probe; omt uninstall --all and byte compare; reinstalled on-demand.`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author's real home; Claude Code 2.1.346, codex-cli 0.177.3, opencode 2.5.1, pi 1.10.0, omp 19.5.1
- Tested revision: `local:9d593cf0978bd4d7b9f795d21f88f5499e7b556318a0d4efc142670aabe6c19b`
- Timestamp: `2026-12-12T13:17:59+00:00`
- Observations: SC-002 5/5 consulted and cited ShareX, 0/5 consulted on neutral prompt; SC-004 5 files byte-identical, ~/.claude.json mcpServers identical (only Claude Code caches differ); proactive hook ran in real Claude Code (exec form, exit 0, 225 ms). Findings FD-001..FD-003.
- Evidence refs: none
- Limitations: none recorded

## EV-025 — passed

- Ticket: `TK-010`
- Acceptance: `AC-019`, `AC-020`, `AC-024`
- Procedure: `node --no-warnings packages/cli/src/bin.ts doctor --json && npm run eval:local && npm run check && npm run typecheck`
- Execution: `executed`
- Environment: Windows 11 Pro, Node v25.2.1; author's real home; Claude Code 2.1.346, codex-cli 0.177.3, opencode 2.5.1, pi 1.10.0, omp 19.5.1
- Tested revision: `local:976b7af9d2867caa695ad7f17a7d9c6b89e02cd0b5e9aa3259a30a033888ab63`
- Timestamp: `2026-12-12T13:18:47+00:00`
- Observations: exit=0; 47.63s
- Evidence refs: none
- Limitations: none recorded

## EV-026 — passed

- Ticket: `TK-001`
- Acceptance: `AC-018`
- Procedure: `npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts`
- Execution: `executed`
- Environment: Local: Windows 11 Pro, Node v25.2.1; re-run after later F2 tickets changed shared files.
- Tested revision: `local:ec9e27cf066605dd7c1c1fe0470e44f91bea985b264fbb5d3438638ac085f062`
- Timestamp: `2026-12-12T13:23:36+00:00`
- Observations: exit=0; 8.77s
- Evidence refs: none
- Limitations: none recorded
