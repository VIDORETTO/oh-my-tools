---
schema: hybrid/ticket
schema_version: 1.0
id: TK-003
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 8
requires: ["TK-001"]
requirement_refs: ["FR-007", "FR-008", "FR-009"]
acceptance_refs: ["AC-006", "AC-007", "AC-008", "AC-009", "AC-010", "AC-011"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/core/src/preferences", "packages/core/src/recommend/rerank.ts", "packages/core/src/catalog.ts", "packages/cli/src/commands/prefs.ts", "packages/core/test/preferences.test.ts", "packages/core/test/rerank.test.ts", "packages/cli/test/prefs.test.ts"]
shared_resources: ["cli-registry", "core-exports"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Muitas regras interagindo (tipos, escopos, precedência, conflitos, filtros e boost) com exemplos literais na spec; o risco é mudar o ranking sem preferências."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---








# TK-003 — Preferências, re-ranking e omt prefs

## Objetivo e limites

Implementa o módulo de preferências (esquema zod, `preferences.toml` global e de projeto com escrita atômica, escopo de sessão em memória, precedência sessão > projeto > global, conflitos, `list/add/remove/explain`), o re-ranking `applyPreferences` aplicado em `catalog.find` (filtros rígidos `block`/`rule`, `boost` limitado, linhas de `why` com o id) e o comando `omt prefs list|add|rm|explain` com `--json`. Cada mudança grava auditoria (TK-001).

Não inclui: a ferramenta MCP `manage_preferences` (TK-006, que reutiliza este módulo); ligar/desligar fontes por conversa (TK-006 usa o `saveConfig` existente).

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → US-002, AC-006..AC-011, FR-007..FR-009, "Limits".
2. `MASTER.md` → §14 (tipos, precedência, exemplo de preferences.toml; o valor padrão de `proactivity` agora é `on_request`, Q-17).
3. `packages/core/src/catalog.ts` → `find`; `packages/core/src/index/search.ts` → `FindItem`, `why`.
4. `packages/core/src/config/sources.ts` → padrão de TOML e escrita.

## Exemplos de aceite

- **AC-006**: catálogo fictício + `boost origin=owned topic=pdf` → `pdf-tools` passa `pdf-merge` em "merge pdf"; `why` cita `pref:<id>`.
- **AC-007**: `block` de X → X some de todas as buscas; `rule only-origin=owned` no projeto P → só próprias em P, outros projetos inalterados.
- **AC-008**: preferência de sessão some ao recriar o store; global/projeto persistem em TOML legível.
- **AC-009**: boost + block para o mesmo alvo e escopo → `preference_conflict` nomeando a existente; escopos diferentes → `explain` mostra a vencedora.
- **AC-010 (CLI)**: `omt prefs list --json` igual a `store.list()`; mudanças geram linha de auditoria.
- **AC-011**: tipo desconhecido / alvo inexistente / escopo de projeto fora de repositório → `preference_invalid`, arquivo inalterado.
- **OT-003**: sem preferências, `catalog.find` devolve exatamente o resultado anterior no catálogo fictício; `npm run eval:local` sem queda.

## Validação

`npx vitest run packages/core/test/preferences.test.ts packages/core/test/rerank.test.ts packages/cli/test/prefs.test.ts packages/core/test/find.test.ts packages/cli/test/parity.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
