---
schema: hybrid/ticket
schema_version: 1.0
id: TK-011
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 23
requires: ["TK-009"]
requirement_refs: ["FR-022"]
acceptance_refs: ["AC-033", "AC-034", "AC-035"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/show.ts", "packages/core/src/extract/usage.ts", "packages/cli/src/commands/show.ts", "packages/core/test/show.test.ts", "packages/cli/test/show.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Luna/Haiku", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Leitura e formatação de cards já extraídos, com saídas literais; o único cálculo novo são comandos de uso derivados de manifestos conhecidos."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---























# TK-011 — `omt show` em três níveis com evidência

## Objetivo e limites

Entrega `catalog.show(id, level)` e `omt show <id> [--usage|--full] [--json]`: resumo; uso (instalação e execução derivadas do manifesto, cada comando com evidência `arquivo@sha`); completo (card inteiro, proveniência e flags). ID inexistente sai com erro e sugestões.

Não inclui: análise T3 (F4), enriquecimento pelo agente (F4).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-005, AC-033 a AC-035, FR-022.
2. `MASTER.md` → Apêndice C — exemplo de Capability Card.
3. `packages/core/src/extract/detectors` (TK-009) — que manifesto gerou cada tipo.
4. `packages/core/src/store/catalog-repo.ts` (TK-004) e o alias de IDs (TK-008).

## Exemplos de aceite

- **AC-033**: capacidade `cli` com `package.json` `{ "name": "pdf-x", "bin": { "pdf-x": "…" } }` no blob `abc123` → `--usage` mostra `npx pdf-x` e `npm i -g pdf-x` com evidência `package.json@abc123`; `pyproject.toml` com `[project.scripts] vtool = …` → `pipx install …`/`vtool`.
- **AC-034**: `--full` → card com `source`, `tier`, `sha`, `extractedAt` e flags `archived`, `fork`, `suspicious`, `owner_changed` quando presentes.
- **AC-035**: `omt show gh:ana/pdf-extrat#` (erro de digitação) → código diferente de zero e sugestão `gh:ana/pdf-extract#`.
- `--json` → mesmo conteúdo estruturado.

## Validação

`npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts`, na raiz. Esperado: todos passando.

## Decisões já resolvidas

- Comandos de uso só derivados de manifestos (sem inventar); quando não há manifesto, o nível de uso diz que não há instruções detectadas.
- Mapa de alterações: ligar `show` em `packages/core/src/catalog.ts` e registrar em `packages/cli/src/commands/registry.ts`.
- Liberdade local: algoritmo de sugestão (distância de edição simples basta).
