---
schema: hybrid/ticket
schema_version: 1.0
id: TK-008
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 4
requires: ["TK-004"]
requirement_refs: ["FR-008", "FR-009", "FR-011", "FR-025"]
acceptance_refs: ["AC-020", "AC-021", "AC-022", "AC-023", "AC-024", "AC-026", "AC-027", "AC-031", "AC-032"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/core/src/sync/detect.ts", "packages/core/src/sync/incremental.ts", "packages/core/src/store/migrations/004_aliases.sql", "packages/core/src/status.ts", "packages/cli/src/commands/status.ts", "packages/core/test/sync-incremental.test.ts", "packages/cli/test/status.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Muitos eventos com aceites literais e o GitHub falso pronto; a dificuldade é a combinação de casos (contagem divergente, renomeação, transferência), não o desenho."}
last_update: "M3 review: standards and spec passed; FD-007 (daily full reconciliation for starred rename/transfer/archive/README) needs author acceptance; FD-008, FD-009 notes"
---




# TK-008 — Sincronização incremental e `omt status`

## Objetivo e limites

Entrega a detecção barata (L0) e a reconciliação incremental (L1/L2 de metadados e README): sem mudanças, termina em até 3 chamadas; nova estrela, estrela removida, renomeação (com alias do ID antigo), transferência de dono (`owner_changed`), README alterado, arquivado e excluído/inacessível são tratados como na spec; `--full` força a reconciliação completa. Entrega também `catalog.status()` e `omt status [--json]`.

Não inclui: árvore e re-extração T2 (TK-009), lock, limite de taxa e interrupção (TK-010).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-004, AC-020 a AC-024, AC-026, AC-027, AC-031, AC-032, FR-008, FR-009, FR-011, FR-025.
2. `MASTER.md` → §11.1, §11.5 e §10.2 — níveis, eventos e identidade.
3. `docs/adr/ADR-004-sync-incremental.md` (TK-002) — consultas e orçamento decididos.
4. `packages/core/src/sync/engine.ts` e `packages/source-github/test/fake-github.ts` (TK-004) — onde ligar o L0 e como mutar o falso.

## Exemplos de aceite

- **AC-020**: sync completa + nenhuma mutação + `sync()` → `apiCalls ≤ 3` no contador do falso, relatório `changed: false`.
- **AC-021**: `fake.star("zed/new-tool")` → só `zed/new-tool` indexado; `card_sha` dos demais igual ao anterior; `find("new tool")` o retorna.
- **AC-022**: `fake.unstar("bob/lib-x")` → `totalCount` diverge, reconciliação, status `gone`, fora do `find`, linha ainda no catálogo.
- **AC-023**: `fake.rename("bob/lib-x", "bob/lib-y")` (mesmo `node_id`) → uma capacidade `gh:bob/lib-y#`; `show("gh:bob/lib-x#")` resolve para ela.
- **AC-024**: `fake.transfer("eve/tool-y", "mallory")` → `owner_changed` visível em `find` e `show`.
- **AC-026**: `fake.setReadme("eve/tool-y", "…novo texto…")` → card re-extraído; busca pelo texto novo o encontra.
- **AC-027**: `fake.archive(...)` → flag e motivo no resultado; `fake.delete(...)` (404) → `gone`.
- **AC-031**: `omt status --json` → `lastSync`, `pending`, `errors`, `rate.remaining`, contagens por origem e tier.
- **AC-032**: `sync({ full: true })` sem divergência → reconciliação completa executada (contador > 3).

## Validação

`npx vitest run packages/core/test/sync-incremental.test.ts packages/cli/test/status.test.ts`, na raiz. Esperado: todos passando; as contagens de chamadas vêm do contador do falso (OT-003).

## Decisões já resolvidas

- Alias gravado na mesma transação que atualiza o ID público (OT-009).
- Feed de eventos do GitHub não é usado (ADR-004).
- Mapa de alterações: ligar o L0 em `packages/core/src/sync/engine.ts` e `status` em `packages/core/src/catalog.ts` (pontos de composição; ligação curta). Registrar `status` em `packages/cli/src/commands/registry.ts`.
