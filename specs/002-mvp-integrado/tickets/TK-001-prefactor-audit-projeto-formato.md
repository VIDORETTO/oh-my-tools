---
schema: hybrid/ticket
schema_version: 1.0
id: TK-001
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 12
requires: []
requirement_refs: ["FR-012"]
acceptance_refs: ["AC-018"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/core/src/audit", "packages/core/src/project.ts", "packages/core/src/recommend/format.ts", "packages/cli/src/commands/find.ts", "packages/core/src/sync/engine.ts", "packages/core/test/audit.test.ts", "packages/core/test/project.test.ts", "packages/core/test/format.test.ts"]
shared_resources: ["core-exports"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Três módulos pequenos e puros com contrato fechado no plano; o cuidado é manter a saída do omt find idêntica ao F1."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---












# TK-001 — Prefactor: auditoria, resolvedor de projeto e formatador compartilhado

## Objetivo e limites

Cria as peças que os tickets paralelos seguintes usam: `appendAudit` (linha JSON em `<data_dir>/logs/audit.jsonl`, sem segredos), `resolveProject(cwd)` (raiz git e remoto normalizado) e o formatador de resultados do `find` movido do CLI para o núcleo (`formatFindText`, `formatCompact` com orçamento de tokens, `estimateTokens`). A sync passa a gravar uma linha de auditoria ao terminar.

Não inclui: preferências, eventos, MCP, instalação (os outros produtores do audit são ligados nos seus tickets).

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → AC-018, FR-012, "Limits" (definição de projeto).
2. `specs/002-mvp-integrado/plan.md` → tabela de módulos (audit, project, format) e OT-007.
3. `packages/cli/src/commands/find.ts` → `formatText` (a extrair).
4. `packages/core/src/sync/engine.ts` → fim da execução (onde registrar a auditoria).

## Exemplos de aceite

- **AC-018 (sync)**: data dir temporário + sync com o GitHub falso → `logs/audit.jsonl` ganha uma linha `{ ts, action: "sync", summary }`; um token `ghp_…` no `details` aparece redigido. Oráculo: regex de token do F1.
- **Formato**: o catálogo fictício do F1 + `omt find "pdf"` → saída de texto byte a byte igual à de antes da extração (capturar antes de mudar). `formatCompact` com 5 resultados respeita o limite passado.
- **Projeto**: repositório git temporário com remoto `git@github.com:Ana/Kit.git` → `{ id: "github.com/ana/kit", root }`; fora de repositório → `null`.

## Validação

`npx vitest run packages/core/test/audit.test.ts packages/core/test/project.test.ts packages/core/test/format.test.ts packages/cli/test/find.test.ts packages/core/test/sync-initial.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
