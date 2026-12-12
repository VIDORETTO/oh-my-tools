---
schema: hybrid/ticket
schema_version: 1.0
id: TK-009
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 4
requires: ["TK-005", "TK-006"]
requirement_refs: ["FR-018", "FR-019"]
acceptance_refs: ["AC-025", "AC-026", "AC-027"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/cli/src/hook.ts", "packages/cli/test/hook.test.ts", "packages/core/src/recommend/gate.ts", "packages/harness/src/adapters/claude-code.ts", "docs/spikes/S4-hook-latency.md"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Latência e fail-open com processo real no Windows, gating com cooldown e texto injetado sem tom imperativo (R1); é a fatia cortável do F2."}
last_update: Reviewed by coordinator; exec-form hook matches R1 docs; p95 212 ms.
---




# TK-009 — Modo proativo opcional: hook do Claude Code com gating

## Objetivo e limites

Implementa `omt install claude-code --proactive` (hook `UserPromptSubmit` no escopo do usuário, comando `node <abs>/packages/cli/src/hook.ts`, timeout 5 s, e preferência global `proactivity = contextual`), a entrada mínima `hook.ts` (`decide(input, deps)` puro + `main`), o gating (`gate.ts`: nível de proatividade, limiar, cooldown de 24 h por projeto via eventos, até 3 opções), o texto injetado ≤ 150 tokens como fatos, e mede o p95 da latência (S4 reduzido) em `docs/spikes/S4-hook-latency.md`.

Não inclui: hooks em outros harnesses; SessionStart.

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → US-007, AC-025..AC-027, FR-018.
2. `research/R1-claude-code.md` → hooks (contrato, additionalContext, Windows, aviso sobre texto imperativo).
3. `MASTER.md` → §13.3 e §13.4 (gating e formato, agora opt-in).
4. `packages/core/src/recommend/format.ts`, `packages/core/src/feedback/`.

## Exemplos de aceite

- **AC-025**: home falso + `--proactive` → settings.json do usuário ganha um único hook omt, preferências com `proactivity = contextual`; sem a flag, nenhum hook; uninstall remove o hook.
- **AC-026**: JSON gravado de `UserPromptSubmit` com prompt "preciso juntar uns PDFs" e catálogo fictício → `additionalContext` ≤ 150 tokens, só fatos; prompt sem relação ou `on_request` → nenhuma saída.
- **AC-027**: catálogo ausente / JSON inválido / processamento > 1 s → exit 0 sem saída; mesma capacidade no mesmo projeto em 24 h → não repete.
- Latência: p95 de 30 execuções do processo real registrado; meta NFR-02 < 300 ms (se falhar, documentar como experimental, sem bloquear).

## Validação

`npx vitest run packages/cli/test/hook.test.ts packages/harness/test` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
