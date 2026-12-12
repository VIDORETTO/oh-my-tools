---
schema: hybrid/ticket
schema_version: 1.0
id: TK-017
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 11
requires: ["TK-010", "TK-016"]
requirement_refs: ["FR-021", "FR-026", "FR-027"]
acceptance_refs: ["AC-042", "AC-043"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/cli/test/parity.test.ts", "packages/core/test/library-errors.test.ts", "scripts/bench.ts", "scripts/bench", "docs/adr/ADR-003-storage.md"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Paridade e erros são testes diretos; o bench exige gerar 2 mil repositórios sintéticos e medir com cuidado para decidir o ADR-003."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---











# TK-017 — Paridade biblioteca × CLI, erros tipados e bench de escala

## Objetivo e limites

Prova que a CLI é uma camada fina (mesmo resultado que a biblioteca) e que a biblioteca nunca escreve no stdout nem encerra o processo. Mede escala com dados sintéticos (2 mil repositórios, 5 mil capacidades) e decide o ADR-003 (armazenamento: `node:sqlite` × `better-sqlite3`; vetores em BLOB × `sqlite-vec`).

Não inclui: otimizações além do necessário para as metas; se uma meta falhar, o ticket devolve o número e a hipótese à planejadora.

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-008, AC-042, AC-043, FR-021, FR-026, FR-027, SC-002 a SC-004.
2. `specs/001-catalogo-local/plan.md` → "Chosen approach…" itens 1 a 3, OT-005, OT-008.
3. `packages/core/src/catalog.ts` e `packages/cli/src/run.ts`; `packages/source-github/test/fake-github.ts` (gerar contas grandes).

## Exemplos de aceite

- **AC-042**: catálogo fictício + 10 consultas (PT e EN, incluindo uma `none`) → para cada uma, `JSON.parse(saída de run(["find", q, "--json", "--limit", "5"]))` é igual a `catalog.find({ goal: q, limit: 5 })` serializado.
- **AC-043**: para `catalog_missing`, `config_invalid`, `catalog_too_new` e `golden_invalid` → a biblioteca lança `OmtError` com o `code`; espiões de `process.stdout.write` e `process.exit` sem chamadas.
- **Bench (SC-002 a SC-004)**: `npm run bench` → sync sem mudanças sobre 2 mil repositórios falsos < 30 s e < 50 pontos; T1 inicial < 10 min com zero LLM; `find` p95 < 150 ms sobre 5 mil capacidades; o relatório registra CPU, RAM, SO e versão do Node.

## Validação

`npx vitest run packages/cli/test/parity.test.ts packages/core/test/library-errors.test.ts` e `npm run bench`, na raiz. Esperado: testes passando, metas do bench atingidas e ADR-003 com status Decidido.

## Decisões já resolvidas

- O bench exclui a latência de rede (falso em memória); a rede real é medida no TK-002 e no TK-018.
- Mapa de alterações: acrescentar o script `bench` no `package.json` raiz (ponto de composição).
- Liberdade local: gerador de dados sintéticos, desde que tenha READMEs variados em PT e EN.
