---
schema: hybrid/ticket
schema_version: 1.0
id: TK-002
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 8
requires: ["TK-001"]
requirement_refs: ["FR-001", "FR-002", "FR-003", "FR-004", "FR-005", "FR-006"]
acceptance_refs: ["AC-001", "AC-002", "AC-003", "AC-004", "AC-005"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/mcp", "packages/cli/src/commands/mcp.ts", "packages/cli/test/mcp-process.test.ts", "docs/spikes/S6-mcp.md"]
shared_resources: ["cli-registry", "npm-lock"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Integração com SDK v2 recém-lançado e duas eras do protocolo; exige verificar o .d.ts instalado e um teste de processo real, mas o contrato das ferramentas está fechado."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---








# TK-002 — Servidor MCP: S6, find_capabilities, get_capability, recursos, prompts e omt mcp

## Objetivo e limites

Cria `@oh-my-tools/mcp` com `@modelcontextprotocol/server` 2.5.0 (versão exata) servindo as eras 2025 e 2026 (`serveStdio`), as ferramentas `find_capabilities` e `get_capability`, o recurso `omt://capability/{id}`, os prompts `omt-find` e `omt-prefs`, e as instruções do servidor no modo sob demanda (Q-17). Registra o comando `omt mcp`. Antes, o spike S6 confirma no `.d.ts` instalado onde ficam `instructions` e como testar em processo, e registra em `docs/spikes/S6-mcp.md` a matriz de clientes (versões dos 5 harnesses da spec) com a era que cada um usa, quando verificável sem configurar o harness.

Não inclui: `manage_preferences`, `record_feedback`, `catalog_status`, sync preguiçosa e eventos `suggested` (TK-006); instalação nos harnesses (TK-005/TK-007).

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → US-001, AC-001..AC-005, FR-001..FR-006.
2. `specs/002-mvp-integrado/research/R4-mcp-sdk-and-codebase.md` → §A inteiro; `R1-claude-code.md` → instruções do servidor e prompts.
3. `packages/core/src/index/search.ts` → `FindResultSchema`; `packages/core/src/show.ts`.
4. `packages/core/src/recommend/format.ts` (TK-001) → `formatCompact`.

## Exemplos de aceite

- **AC-001**: catálogo fictício do F1 (`packages/core/test/fixtures/catalog-fictional`) + cliente MCP em processo chama `find_capabilities({ goal: "extract tables from PDF invoices" })` → `pdf-extract` e `docling` no top 5, conteúdo estruturado válido, texto ≤ 600 tokens.
- **AC-002**: "receita de bolo de cenoura" → lista vazia + frase curta.
- **AC-003**: `get_capability({ id, level: "usage" })` deep-equal a `omt show <id> --usage --json`; id inexistente → erro de ferramenta `capability_not_found` com sugestões, servidor segue vivo.
- **AC-004**: `node packages/cli/src/bin.ts mcp` como processo real → cada linha do stdout é JSON-RPC válido; as ferramentas registradas neste ticket (2) aparecem na lista; o teste do orçamento de 1.500 tokens mede as definições registradas e fica parametrizado para o TK-006 completar as 5; as instruções tratam o pedido do usuário como gatilho e não convidam a sugerir sem pedido.
- **AC-005**: prompts `omt-find`(goal) e `omt-prefs` listados; recurso `omt://capability/{id}` devolve o cartão.

## Validação

`npx vitest run packages/mcp/test packages/cli/test/mcp-process.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
