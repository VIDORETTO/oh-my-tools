---
schema: hybrid/ticket
schema_version: 1.0
id: TK-010
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 22
requires: ["TK-008"]
requirement_refs: ["FR-012"]
acceptance_refs: ["AC-028", "AC-029", "AC-030"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/sync/lock.ts", "packages/core/src/sync/budget.ts", "packages/core/test/sync-ratelimit.test.ts", "packages/cli/test/sync-process.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Sol/Opus", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Concorrência entre processos, WAL, transações e retomada após morte do processo exigem raciocínio cuidadoso e testes com processos reais."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---






















# TK-010 — Lock, limite de taxa, interrupção e orçamento

## Objetivo e limites

Entrega uma sincronização segura: um único `sync` por catálogo (`sync.lock` com PID e horário, obsoleto se o PID não existir ou passar de 30 min), espera e retomada em limites de taxa, parada dentro do orçamento com pendências registradas, e catálogo consistente após interrupção. Leituras (`find`, `show`, `status`) continuam funcionando durante a sincronização.

Não inclui: agendamento pelo SO (F4), sincronização preguiçosa em segundo plano (F2).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → AC-028 a AC-030, FR-012 e "Limits…" (rede, concorrência).
2. `specs/001-catalogo-local/plan.md` → "Data, compatibility…" (atomicidade, lock, orçamento) e OT-002.
3. `packages/core/src/sync/engine.ts` (TK-004) e `packages/source-github/test/fake-github.ts` (injeção de falhas).

## Exemplos de aceite

- **AC-028**: falso responde `403` com `retry-after: 2` na 3ª chamada e depois 200 + relógio falso → sync espera, conclui e o relatório registra a espera; com orçamento de 5 chamadas → para, `pending` lista o que faltou, e a próxima execução retoma do cursor; `find` funciona entre as duas.
- **AC-029**: **dois processos reais** de Node no mesmo `OMT_DATA_DIR` → o segundo sai com código diferente de zero e "sincronização em andamento"; `PRAGMA integrity_check` = `ok`.
- **AC-030**: processo de sync morto (`SIGKILL`/`taskkill /F`) no meio de uma página → próxima execução conclui; nenhum repositório com metadados sem cards; contagens finais iguais às de uma sync sem interrupção.
- Efeito proibido: lock órfão impedindo sincronizações para sempre.

## Validação

`npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts`, na raiz, em Windows e Linux. Esperado: todos passando. Chamadas sequenciais no mesmo processo não contam como evidência de AC-029/AC-030 (OT-002).

## Decisões já resolvidas

- Lock por `open(..., 'wx')`; WAL; `BEGIN IMMEDIATE` por repositório; cursor salvo após cada página.
- O throttling do Octokit trata `retry-after`/`x-ratelimit-reset`; o orçamento conta chamadas e pontos do `rateLimit`.
- Mapa de alterações: ligar lock e orçamento em `packages/core/src/sync/engine.ts` (ponto de composição).
- Liberdade local: como o teste mata o processo em cada SO.
