---
schema: hybrid/ticket
schema_version: 1.0
id: TK-014
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 4
requires: ["TK-009"]
requirement_refs: ["FR-005", "FR-028"]
acceptance_refs: ["AC-044", "AC-045"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/sources/registry.ts", "packages/core/test/source-adapter.test.ts", "packages/core/test/generality.test.ts", "docs/extending/source-adapter.md"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Luna/Haiku", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "A Interface SourceAdapter já existe; o ticket a exercita com um adaptador de teste e um teste de auditoria, com resultados observáveis diretos."}
---




# TK-014 — Interface de adaptador de fonte e generalidade

## Objetivo e limites

Prova que o núcleo não depende do GitHub nem do autor: um adaptador de teste ("pasta local fictícia") registrado pelo registro de fontes gera capacidades encontráveis pelo `find` sem mudar o núcleo; um toolkit fictício com outras convenções é segmentado; um teste de auditoria falha se `packages/*/src` contiver identificadores do autor. Documenta a Interface em `docs/extending/source-adapter.md` (inglês).

Não inclui: adaptador real de pastas locais (F6).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-009, AC-044, AC-045, FR-005, FR-028.
2. `packages/core/src/sources/adapter.ts` (TK-004) — a Interface.
3. `specs/001-catalogo-local/plan.md` → OT-007.

## Exemplos de aceite

- **AC-045**: adaptador em memória com dois "repositórios" (`local:demo/a`, `local:demo/b`) registrado via `registerSource` → `sync()` e `find("demo a")` retornam a capacidade; nenhum arquivo de `packages/core/src` alterado para isso.
- **AC-044**: conta fictícia `joana` com toolkit `joana/kit` usando `ferramentas/` e `pacotes/` → subcapacidades encontradas (reaproveita fixtures do TK-009 ou acrescenta uma).
- **Auditoria (OT-007)**: `generality.test.ts` procura em `packages/*/src` os padrões do autor listados no próprio teste (login, nome do toolkit, caminhos de usuário) → zero ocorrências.

## Validação

`npx vitest run packages/core/test/source-adapter.test.ts packages/core/test/generality.test.ts`, na raiz. Esperado: todos passando.

## Decisões já resolvidas

- O registro aceita adaptadores por `kind`; o GitHub é registrado pela CLI, não pelo núcleo.
- Mapa de alterações: expor `registerSource` em `packages/core/src/index.ts` (ponto de composição).
