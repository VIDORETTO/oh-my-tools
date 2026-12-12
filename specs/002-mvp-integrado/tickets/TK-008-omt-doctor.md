---
schema: hybrid/ticket
schema_version: 1.0
id: TK-008
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 6
requires: ["TK-002", "TK-005"]
requirement_refs: ["FR-017"]
acceptance_refs: ["AC-024"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/cli/src/commands/doctor.ts", "packages/cli/test/doctor.test.ts"]
shared_resources: ["cli-registry"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Agrega verificações já disponíveis (status, auth, modelo, adaptadores.verify, handshake real) em linguagem simples; comportamento direto."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---






# TK-008 — omt doctor

## Objetivo e limites

Implementa `omt doctor [--json]`: catálogo (existe, última sync), autenticação (como `omt auth status`), modelo de embeddings (instalado/ausente, recomendando baixar quando ausente, FD-021), latência de um `find`, e por harness (via `adapter.verify`): instalado, entrada MCP apontando para este `omt` (caminho existe, OT-006), skill presente, handshake do servidor em processo real em até 10 s. Código 0 só sem problemas.

Não inclui: corrigir problemas automaticamente.

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → US-006, AC-024, FR-017.
2. `packages/harness/` → `verify`; `packages/cli/src/commands/auth.ts`, `status.ts`, `search-model.ts`.

## Exemplos de aceite

- **AC-024**: home falso com claude-code instalado e codex ausente → texto e `--json` listam os dois estados; servidor real responde ao handshake; um caminho de `bin.ts` inexistente na entrada → problema reportado e código ≠ 0.

## Validação

`npx vitest run packages/cli/test/doctor.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
