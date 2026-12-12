---
schema: hybrid/ticket
schema_version: 1.0
id: TK-007
effort: 001-catalogo-local
type: data
status: done
ticket_revision: 28
requires: ["TK-004"]
requirement_refs: ["FR-023", "FR-024"]
acceptance_refs: ["AC-041"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/eval/golden.ts", "packages/core/test/golden.test.ts", "scripts/golden/draft.ts", "eval/local/golden.toml"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Luna/Haiku", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Parser com esquema simples e um rascunho gerado do catálogo; o julgamento de relevância é do autor, não da executora."}
last_update: Golden remapped to live catalog after author's repo rename (oficina); re-verified.
---




























# TK-007 — Formato do golden set e golden set v0

## Objetivo e limites

Entrega o formato TOML do golden set com parser e validação (`loadGolden(path) → GoldenSet`, erro com linha e campo), um script que gera um **rascunho** de cerca de 80 consultas a partir do catálogo real do autor (PT e EN, cerca de 30% candidatas a `none`), e o golden set v0 rotulado pela executora em `eval/local/golden.toml` (pasta ignorada pelo git).

Não inclui: métricas e `omt eval` (TK-015). Spec rev 2 (decisão do autor em 2026-12-09): a executora escreve as consultas sobre o catálogo real e atribui os rótulos; o autor pode revisá-los depois.

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → FR-023, FR-024, AC-041, SC-007 e a decisão "Dados do autor".
2. `MASTER.md` → §19.1 e §19.2 — tamanho, idiomas, proporção de `none`.
3. `packages/core/src/store/catalog-repo.ts` (TK-004) — de onde o rascunho lê nomes, resumos e origens.

## Exemplos de aceite

- **AC-041**: arquivo com `[[query]]` sem `text`, ou `expect = "x"` (string em vez de lista) → `OmtError("golden_invalid")` citando linha e campo; nenhuma métrica é calculada.
- Formato válido: `[[query]] text = "gravar a tela e gerar GIF"`, `lang = "pt"`, `expect = ["gh:owner/repo#"]` ou `expect = []` para `none`, `notes` opcional.
- Rascunho: `npx tsx scripts/golden/draft.ts --out eval/local/golden.draft.toml` → arquivo válido pelo parser, com consultas marcadas `# TODO: confirmar`.
- Efeito proibido: o rascunho ou o golden do autor em pasta versionada.

## Validação

`npx vitest run packages/core/test/golden.test.ts`, na raiz. Esperado: parser e erros passando. Depois, golden set rotulado pela executora: `eval/local/golden.toml` válido pelo parser, com ≥ 60 consultas, PT e EN, ~30% `none`, registrado com `evidence add --executed`.

## Decisões já resolvidas

- TOML em vez do YAML citado no MASTER §19.1 (mesmo parser da configuração; registrado no plano, item 10).
- IDs esperados usam o ID público das capacidades; após renomeações, o alias resolve (TK-008).
- Liberdade local: heurística do rascunho, desde que cubra toolkit, próprios e estrelas.
