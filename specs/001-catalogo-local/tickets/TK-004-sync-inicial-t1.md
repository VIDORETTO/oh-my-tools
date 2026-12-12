---
schema: hybrid/ticket
schema_version: 1.0
id: TK-004
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 38
requires: ["TK-002", "TK-003"]
requirement_refs: ["FR-002", "FR-003", "FR-006", "FR-013", "FR-025", "FR-027"]
acceptance_refs: ["AC-007", "AC-008", "AC-011"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/sources/adapter.ts", "packages/core/src/sync/engine.ts", "packages/core/src/sync/reconcile.ts", "packages/core/src/sync/report.ts", "packages/core/src/extract/readme.ts", "packages/core/src/extract/card.ts", "packages/core/src/store/migrations/002_catalog.sql", "packages/core/src/store/catalog-repo.ts", "packages/core/test/sync-initial.test.ts", "packages/source-github/src/source.ts", "packages/source-github/test/fake-github.ts", "packages/source-github/test/fake-matches-recorded.test.ts", "packages/cli/src/commands/sync.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Sol/Opus", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Fixa contratos que todo o resto usa (SourceAdapter, esquema do catálogo, GitHub falso) com restrições entre módulos; erro aqui custa retrabalho em vários tickets."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---






































# TK-004 — GitHub falso e sincronização inicial T1

## Objetivo e limites

Entrega a primeira sincronização: `omt sync` lê repositórios próprios e estrelas pelo adaptador GitHub, aplica a política de forks e grava um card T1 por repositório (metadados, tópicos, linguagens, licença, sinais de saúde, resumo determinístico do README), com identidade por `node_id` e relatório (duração, repositórios, capacidades, chamadas). Cria o `SourceAdapter`, o esquema do catálogo, o `SyncEngine` no nível L1 e o `FakeGitHub` em memória, validado contra as respostas públicas gravadas no TK-002.

Não inclui: detecção incremental, status e eventos (TK-008), T2 e toolkit (TK-009), sanitização (TK-005; aqui o README entra com uma função de passagem marcada para o TK-005 substituir), lock e limite de taxa (TK-010), busca (TK-006).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-002, AC-007, AC-008, AC-011, FR-002/003/006/013/025/027.
2. `specs/001-catalogo-local/plan.md` → "Modules…" (`core/sources`, `core/sync`, `@oh-my-tools/source-github`), "Chosen approach…" itens 5 e 6, "Data…" (esquema), OT-003, OT-009.
3. `docs/spikes/S1-github-sync.md` e `docs/adr/ADR-004-sync-incremental.md` (TK-002) — consultas e tamanhos de página decididos.
4. `packages/source-github/src/queries/` (TK-002) e `packages/source-github/src/client.ts` (TK-003).
5. `packages/core/src/store/store.ts` e `migrations/001_init.sql` (TK-001) — `Store` e convenção de migrações; o esquema do catálogo entra como migração 002.

## Exemplos de aceite

- **AC-007**: `FakeGitHub` com próprios `ana/cli-a` (normal), `ana/old` (arquivado), `ana/tpl` (template) e estrelas `bob/lib-x`, `eve/tool-y` + `omt sync` → 5 capacidades T1; origens `owned`,`owned`,`owned`,`starred`,`starred`; flags `archived` em `ana/old`, `template` em `ana/tpl`. Oráculo: valores literais do cenário.
- **AC-008**: forks `ana/fork-ahead` (`ahead_by: 2`) e `ana/fork-even` (`ahead_by: 0`) → origens `owned` e `external`; com `forks.count_as_owned = "never"` na config, a próxima sync deixa ambos `external`.
- **AC-011**: qualquer sync → `SyncReport` com `durationMs`, `repositories`, `capabilities`, `apiCalls` (do contador do falso); nenhum módulo de LLM existe nem é importado.
- **Identidade**: dois repositórios com o mesmo `full_name` em momentos diferentes mas `node_id` distintos → duas entradas; mesmo `node_id` → uma.
- Efeito proibido: escrever metade de um repositório (cards sem metadados); cada repositório entra numa transação.

## Validação

`npx vitest run packages/core/test/sync-initial.test.ts packages/source-github/test/fake-matches-recorded.test.ts`, na raiz. Esperado: todos passando. Representativo (opcional, registrar se feito): `omt sync` com a conta real do autor, conferindo contagens com `gh repo list` e `gh api user/starred`.

## Decisões já resolvidas

- ID público `gh:<owner>/<repo>#<path>`; T1 usa `path` vazio (`gh:ana/cli-a#`) — o TK-009 acrescenta subcapacidades com caminho.
- O `FakeGitHub` é o seam de toda a sincronização e pertence a este ticket. Ele responde a **todas** as operações definidas no TK-002 (L0, L1, árvore REST com ETag e leitura de arquivos em lote), pelo nome da operação GraphQL e pela rota REST; conta chamadas e custo; expõe mutações de estado entre execuções (`star`, `unstar`, `rename`, `transfer`, `archive`, `delete`, `setReadme`, `push`); e injeta falhas (`failNext(status, headers)`). Os tickets seguintes só o usam.
- `packages/core/src/sync/engine.ts` é ponto de composição: os níveis L0 (TK-008), T2 (TK-009), lock e orçamento (TK-010) entram por ligações curtas.
- Resumo do README: título, primeiro parágrafo e seções Usage/Install, sem LLM.
- Liberdade local: formato interno do card JSON, desde que guarde proveniência (fonte, tier, SHA, data).
