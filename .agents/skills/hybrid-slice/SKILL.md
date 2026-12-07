---
name: hybrid-slice
description: Decompose an accepted hybrid contract and plan into vertical execution tickets with stable IDs, real blockers, concrete code context, and generated task views. Use when a standard or expanded effort is ready to become executable by a fresh session or a lower-cost AI.
disable-model-invocation: true
---

# Hybrid slice

**Scope:** standard and expanded efforts only. Compact work stays in `change.md`, with no tickets.

Ticket files are the single editable source for delivery and status; `todo.md` and `backlog.md` are generated from them.

## Propose, then write

1. From `spec.md` and `plan.md`, draft a few vertical slices. Each one is a demonstrable behavior through the modules it uses and fits one fresh session. Prefactoring comes first. Tests, review, and helpers stay inside their behavior slice.
2. Use the model selection rules below. Show one row per ticket in the user's language: deliverable, blockers, model pair, reasoning effort, execution mode, and a one-line reason grounded in the ticket. Confirm granularity, dependencies, and assignments together. Apply the user's corrections before writing.
3. Write each ticket from [the ticket template](../../shared/templates/standard/ticket.md) and get IDs from `hybrid next-id --effort <id> --prefix TK`. Fill every required section; omit the optional ones that do not apply. `requires` lists only genuine blockers, and a predecessor counts only when `done`.

A ticket that leaves a material design (authentication, concurrency, public contract) to the executor stays `blocked`, and the choice goes back to planning. Overlapping `owned_areas` mean serialize the tickets or add a real blocker. See [execution-package.md](../../shared/references/execution-package.md) only when a package field is unclear.

## Recommend the executor

Record the agreed row in the ticket's `recommendation` as one inline JSON object, as shown in the template. Use Luna/Haiku as the first choice for ready delivery tickets. Confirm a settled contract, a local example or a small reading path, and an independently observable acceptance result. Split a costly design decision from its routine implementation when both deliverables are meaningful. Keep a coherent slice together. Preserve an explicit user assignment. The pair names are suggestions for different providers; the runtime determines available models and effort.

| Model pair | Starting effort | Evidence to look for |
| --- | --- | --- |
| Luna/Haiku | medium; low for mechanical edits | Default for bounded delivery with a known interface and an independent check, including work across files when the pattern is established. Use low for exact transformations. |
| Terra/Sonnet | medium | Use when a bounded ticket needs unfamiliar integration, interacting edge cases or a stronger diagnosis after an economic attempt. Explain the concrete uncertainty. |
| Sol/Opus | medium or high | Bounded technical planning at medium. Use high for competing diagnoses, cross-module constraints or a costly review. |
| Astra/Fable | high | An isolated decision with several credible alternatives and costly rework. Reserve max for a documented case where high effort left a consequential question unresolved. |

Raise effort when a credible hypothesis needs more checking. Raise the model tier when forming the hypothesis or reconciling constraints is the difficult part. Return missing product or design decisions to their owner before scheduling delivery.

Use `direct` for one executor at the execution milestone, including sequential tickets that reuse context. Use `subagent` for a separately verifiable assignment when the handoff saves time or an independent review matters. Recommend parallel work only after checking prerequisites, owned areas, shared contracts and runtime state. Use `new_session` when a milestone boundary or an independent evaluation calls for fresh context. The first executor already starts fresh after planning. These are recommendations for approval; this skill does not dispatch workers.

## Close

For tickets sharing a mutable resource outside their files, record the same short identifier in the optional `shared_resources` list on each ticket (for example `[stock-test-db]`). Capture producer/consumer sequencing in `requires`. Only an explicit user request to run multiple subagents activates parallel execution.

Run `hybrid next --effort <id> --write` once: it validates the graph and reports readiness for the first ticket. Then run `hybrid render --effort <id> --view all`. Record the initial ticket count; growth over 20% triggers reconciliation, never deletion of required work.

G3 passes when inputs are current, blockers are satisfied, references are verified, and the first package is ready. Return ticket paths, frontier, and `next_action`: a fresh session with `hybrid-start`.
