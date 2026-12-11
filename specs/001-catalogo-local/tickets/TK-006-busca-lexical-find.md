---
schema: hybrid/ticket
schema_version: 1.0
id: TK-006
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 35
requires: ["TK-001", "TK-004", "TK-005"]
requirement_refs: ["FR-016", "FR-019", "FR-020"]
acceptance_refs: ["AC-012", "AC-014", "AC-015", "AC-016", "AC-018", "AC-019", "AC-037"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/index/lexical.ts", "packages/core/src/index/search.ts", "packages/core/src/index/why.ts", "packages/core/src/store/migrations/003_fts.sql", "packages/core/test/find.test.ts", "packages/core/test/fixtures/catalog-fictional", "packages/cli/src/commands/find.ts", "packages/cli/test/find.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Montar a consulta FTS5 a partir de texto livre, pesos bm25, piso de relevância e peso de origem limitado interagem entre si e precisam de calibração com casos de borda."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---



































# TK-006 — Busca lexical e `omt find` com motivos

## Objetivo e limites

Entrega `catalog.find({ goal, limit })` e `omt find "<objetivo>" [--json] [--limit N]` sobre o índice FTS5: insensível a acentos e maiúsculas, pesos por campo, piso de relevância (lista vazia quando nada é relevante), peso de origem limitado aplicado só acima do piso, penalidade para `suspicious`, e `why` por item. Funciona sem rede.

Não inclui: índice vetorial e fusão RRF (TK-016), fontes ocultas por configuração (TK-013), preferências e gating (F2).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-003, AC-012, AC-014 a AC-016, AC-018, AC-019, AC-037, FR-016, FR-019, FR-020, e "Limits…" (entradas inválidas).
2. `specs/001-catalogo-local/plan.md` → "Chosen approach…" item 8 e "Technical context" (FTS5 e `unicode61 remove_diacritics 2` verificados no Node 24.20).
3. `MASTER.md` → §13.1, §13.2 e §13.4 — recuperação, pesos de origem e formato compacto.
4. `packages/core/src/catalog.ts` (TK-001) e `packages/core/src/store/catalog-repo.ts` (TK-004) — onde ligar `find` e de onde ler os cards.
5. `packages/cli/src/commands/find.ts` (TK-001) — comando a completar.

## Exemplos de aceite

- **AC-012**: catálogo fictício com `ana/toolkit#tools/pdf-extract` ("extrai texto e tabelas de PDF", toolkit) e `ds4sd/docling` ("document conversion with tables", estrela) + `find("extract tables from PDF invoices")` → ambos nos 5 primeiros, cada um com `origin` e `why` citando campos e termos.
- **AC-014**: card "extração de tabelas" + `find("extracao de tabelas")` → encontrado.
- **AC-015**: `fetch` global que lança erro + `find(...)` → mesmos itens e ordem que com rede.
- **AC-016**: `find("receita de bolo de cenoura")` → `[]`, código 0 na CLI, mensagem "nada relevante".
- **AC-018**: toolkit pouco relevante (só "PDF" no README) × estrela muito relevante (nome, resumo e tópicos casam) → estrela acima.
- **AC-019**: `omt find "pdf" --json --limit 3` → JSON válido no esquema zod exportado, ≤ 3 itens com `id`, `name`, `kind`, `origin`, `summary`, `score`, `why`.
- **AC-037 (ranking)**: duas capacidades iguais, uma `suspicious` → a suspeita fica abaixo e mostra a flag.
- Entradas inválidas: `omt find "  "` → código 2; `--limit 0` ou `51` → rejeitado.

## Validação

`npx vitest run packages/core/test/find.test.ts packages/cli/test/find.test.ts`, na raiz. Esperado: todos passando.

## Decisões já resolvidas

- FTS5 externo ao conteúdo, tokenizador `unicode61 remove_diacritics 2`, pesos bm25 nome 10, resumo 5, tópicos 3, README 1; termos da consulta combinados com OR, com prefixo para termos ≥ 4 letras.
- Pesos de origem: toolkit 1,4, próprio 1,3, estrela 1,0, externo 0,7, limitados a 0,5–1,5 e só acima do piso.
- O esquema JSON da saída fica exportado pela biblioteca e é o mesmo da CLI.
- Liberdade local: valor inicial do piso (calibrado depois no TK-015/TK-016), forma do `why`, desde que cite campos, termos e origem.
