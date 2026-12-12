---
schema: hybrid/ticket
schema_version: 1.0
id: TK-007
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 6
requires: ["TK-005"]
requirement_refs: ["FR-016"]
acceptance_refs: ["AC-019", "AC-020", "AC-021", "AC-022", "AC-023"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/harness/src/adapters/codex.ts", "packages/harness/src/adapters/opencode.ts", "packages/harness/src/adapters/pi.ts", "packages/harness/src/adapters/oh-my-pi.ts", "packages/harness/test/adapters", "packages/harness/test/fixtures"]
shared_resources: ["harness-registry"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Quatro adaptadores no mesmo molde do claude-code, cada um com formato de configuração diferente (TOML com bloco, JSONC V2 do OpenCode, mcp.json do Pi/oh-my-pi) e fixtures capturadas das versões instaladas."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---






# TK-007 — Adaptadores codex, opencode, pi e oh-my-pi

## Objetivo e limites

Implementa os adaptadores `codex` (bloco delimitado em `~/.codex/config.toml` com `[mcp_servers.omt]`, `startup_timeout_sec` adequado, skill em `~/.agents/skills/omt/`; cobre o ChatGPT desktop), `opencode` (V2: `mcp.servers.omt` com `command` em array, JSONC via `jsonc-parser`; local de configuração no Windows verificado com `opencode debug paths` ou equivalente, somente leitura), `pi` (`~/.pi/agent/mcp.json`) e `oh-my-pi` (`~/.omp/agent/mcp.json`; verificar se lê `~/.agents/skills`, senão copiar a skill para o diretório dele). Captura fixtures reais dos formatos das versões instaladas (sem dados pessoais).

Não inclui: hooks/plugins/extensões (F3); executar install real (TK-010).

## Leitura em ordem

1. `specs/002-mvp-integrado/research/R2-codex-chatgpt.md` e `R3-opencode-pi.md` (inteiros).
2. `packages/harness/` (TK-005) → interface, editores, manifesto e o adaptador `claude-code` como molde.
3. `specs/002-mvp-integrado/spec.md` → AC-019..AC-023, D-005.

## Exemplos de aceite

- **AC-019**: para cada harness, home falso com a configuração do usuário (com comentários) → entrada `omt` criada, comentários e entradas do usuário preservados, skill instalada, backup e manifesto.
- **AC-020/021/022/023**: os mesmos casos do TK-005, parametrizados por adaptador.
- Codex: TOML resultante válido no parser, sem `[mcp_servers.omt]` duplicado; caminhos Windows em literais TOML com aspas simples.

## Validação

`npx vitest run packages/harness/test` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
