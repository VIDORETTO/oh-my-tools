---
schema: hybrid/ticket
schema_version: 1.0
id: TK-015
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 10
requires: ["TK-006", "TK-007"]
requirement_refs: ["FR-023"]
acceptance_refs: ["AC-039", "AC-040"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/eval/metrics.ts", "packages/core/src/eval/run.ts", "packages/cli/src/commands/eval.ts", "eval/golden.example.toml", "packages/core/test/eval.test.ts", "packages/cli/test/eval.test.ts", "packages/core/test/fixtures/eval-catalog"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Luna/Haiku", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Métricas padrão (Recall@5, MRR, precisão de silêncio) com valores calculáveis à mão sobre um golden set fictício pequeno."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---










# TK-015 — `omt eval` e golden set de exemplo

## Objetivo e limites

Entrega `runEval(catalog, golden, thresholds)` e `omt eval --golden <arquivo> [--json] [--min-recall5 x] [--min-mrr y] [--min-silence z]`: Recall@5, MRR, precisão de silêncio (casos `none` em que a busca devolveu vazio), lista de falhas com esperado × obtido, e código de saída diferente de zero abaixo do limiar. Cria `eval/golden.example.toml` fictício e público, usado pelos testes (logo, pela CI).

Não inclui: golden do autor (TK-007), calibração do piso com vetores (TK-016).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-007, AC-039, AC-040, FR-023.
2. `MASTER.md` → §19.2 — definições e metas.
3. `packages/core/src/eval/golden.ts` (TK-007) e `packages/core/src/index/search.ts` (TK-006).

## Exemplos de aceite

- **AC-039**: catálogo fictício + golden com 4 consultas (2 acertos no 1º lugar, 1 acerto no 3º, 1 `none` com resultado vazio) → Recall@5 = 1,00, MRR = (1 + 1 + 1/3) / 3 = 0,78 (só consultas com esperado), precisão de silêncio = 1,00; falhas listadas vazias. Oráculo: conta feita à mão no teste.
- Caso com falha: esperado fora do top 5 → aparece em `failures` com esperado e os 5 obtidos.
- **AC-040**: `--min-recall5 0.9` com Recall@5 = 0,75 → código de saída 1 e a métrica destacada.
- `--json` → mesmo resultado estruturado.

## Validação

`npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts`, na raiz. Esperado: todos passando; como os testes rodam o golden de exemplo com limiar, a CI do TK-001 já bloqueia regressões.

## Decisões já resolvidas

- MRR e Recall consideram só consultas com `expect` não vazio; silêncio considera só `expect = []`.
- Mapa de alterações: registrar `eval` em `packages/cli/src/commands/registry.ts`.
