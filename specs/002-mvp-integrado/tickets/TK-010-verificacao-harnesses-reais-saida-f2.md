---
schema: hybrid/ticket
schema_version: 1.0
id: TK-010
effort: 002-mvp-integrado
type: verification
status: done
ticket_revision: 4
requires: ["TK-006", "TK-007", "TK-008"]
requirement_refs: ["FR-003", "FR-016"]
acceptance_refs: ["AC-019", "AC-020", "AC-024"]
spec_revision: 1
plan_revision: 1
owned_areas: ["docs/spikes/F2-exit.md", "MASTER.md"]
shared_resources: ["real-home"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "new_session", "reason": "Execução real autorizada nos 5 harnesses da máquina do autor e avaliação independente dos critérios de sucesso; contexto novo evita viés de quem implementou."}
last_update: Coordinator ran the real-harness verification with the author's authorization; F2 exit report and MASTER v0.5.
---




# TK-010 — Verificação nos harnesses reais e saída do F2

## Objetivo e limites

Com autorização do autor: `omt install --all` na home real, `omt doctor`, e em cada harness (Claude Code, Codex CLI, ChatGPT desktop se acessível, OpenCode, Pi, oh-my-pi) a pergunta "do I have a tool to <objetivo do golden>?" e uma pergunta sem pedido de ferramenta (o agente não deve consultar), registrando versão, data e resposta (SC-002); `npm run eval:local` (SC-003); `omt uninstall --all` e comparação de hashes (SC-004), reinstalando depois se o autor quiser. Escreve `docs/spikes/F2-exit.md` e atualiza o MASTER (§16, §17 com as correções das pesquisas, §20, §23, histórico).

Não inclui: corrigir falhas (viram tickets corretivos).

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → Success criteria e Decisions.
2. `docs/spikes/S6-mcp.md`, `S4-hook-latency.md`, `research/R1..R4`.

## Exemplos de aceite

- **SC-002**: tabela por harness com versão, pergunta, ferramenta chamada (sim/não), capacidade citada e observação.
- **SC-004**: hashes antes do install e depois do uninstall iguais por arquivo (ou só entradas omt removidas, com aviso, para arquivos vivos como `~/.claude.json`).

## Validação

`npx tsx packages/cli/src/bin.ts doctor --json && npm run eval:local && npm run check` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
