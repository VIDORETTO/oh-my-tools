---
schema: hybrid/ticket
schema_version: 1.0
id: TK-006
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 6
requires: ["TK-002", "TK-003", "TK-004"]
requirement_refs: ["FR-001", "FR-002", "FR-009", "FR-011", "FR-013", "FR-014"]
acceptance_refs: ["AC-004", "AC-008", "AC-010", "AC-013", "AC-015", "AC-016", "AC-017"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/mcp", "packages/cli/src/commands/mcp.ts", "packages/cli/test/mcp-process.test.ts", "packages/core/src/status.ts"]
shared_resources: ["core-exports"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Liga módulos já prontos às 3 ferramentas restantes; a parte delicada é a sync em segundo plano sem bloquear o handshake e sem tocar o stdout."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---






# TK-006 — MCP: manage_preferences, record_feedback, catalog_status, eventos suggested e sync preguiçosa

## Objetivo e limites

Completa o servidor: `manage_preferences` (list/add/remove/explain + ligar/desligar fontes em linguagem simples via `saveConfig`; escopo de sessão vive no processo), `record_feedback` (accepted/rejected/note), `catalog_status` (`status`, `sync` não bloqueante, `profile`), eventos `suggested` gravados a cada `find_capabilities` com resultados, a sync preguiçosa ao iniciar (`lastSync` > 24 h, lock do F1), e o recurso `omt://preferences`. Fecha o orçamento de 1.500 tokens das 5 definições (OT-002).

Não inclui: instalação; hook.

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → AC-004, AC-008, AC-010, AC-013, AC-015..AC-017, FR-009, FR-013, FR-014.
2. `packages/mcp/` (TK-002), `packages/core/src/preferences/` (TK-003), `packages/core/src/feedback/` (TK-004).
3. `packages/core/src/status.ts` e `catalog.ts` → `status()`, `sync()`, lock.

## Exemplos de aceite

- **AC-010 (MCP)**: `manage_preferences({ action: "list" })` deep-equal a `omt prefs list --json`.
- **AC-008**: preferência de sessão criada pelo MCP some ao reiniciar o servidor.
- **AC-013**: `find_capabilities` com 3 resultados → 3 eventos `suggested`; `record_feedback({ capabilityId, outcome: "rejected", reason })` grava o evento.
- **AC-015**: `catalog_status({ action: "status" })` igual a `omt status --json`; `profile` lista fontes, contagens, preferências e anotações com origem.
- **AC-016**: data dir com última sync antiga + processo real → handshake responde antes de a sync terminar (fonte falsa lenta), uma linha de audit da sync; sync recente → nada disparado; lock ocupado → não duplica.
- **AC-017**: `catalog_status({ action: "sync" })` responde "started" ou "already running" sem esperar.
- **AC-004**: com as 5 ferramentas, definições ≤ 1.500 tokens; stdout só JSON-RPC.

## Validação

`npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
