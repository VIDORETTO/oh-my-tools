---
schema: hybrid/ticket
schema_version: 1.0
id: TK-003
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 24
requires: ["TK-001"]
requirement_refs: ["FR-001"]
acceptance_refs: ["AC-001", "AC-002", "AC-046"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/sources/credentials.ts", "packages/source-github/package.json", "packages/source-github/src/client.ts", "packages/source-github/src/credentials", "packages/source-github/src/read-only.ts", "packages/source-github/test/credentials.test.ts", "packages/source-github/test/read-only.test.ts", "packages/cli/src/commands/auth.ts", "packages/cli/test/auth.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Toca segurança (vazamento de token, escrita na API) e integra subprocesso do gh, keyring nativo e ganchos do Octokit; precisa de diagnóstico cuidadoso."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---
























# TK-003 — Credenciais e cliente GitHub somente leitura

## Objetivo e limites

Entrega o acesso ao GitHub: credencial reutilizada do `gh` (subprocesso `gh auth token`, nunca gravada) ou token guardado no cofre do SO (`@napi-rs/keyring`), aviso quando a credencial tem escopos de escrita (lidos de `x-oauth-scopes`), cliente Octokit com throttling/retry e uma guarda que recusa qualquer escrita antes de sair da máquina. CLI: `omt auth status|login|logout`.

Não inclui: perguntas do `omt init` (TK-013), consultas de sincronização (TK-002/TK-004).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → FR-001, AC-001, AC-002, AC-046 e decisão "Credencial do `gh`" — contrato.
2. `specs/001-catalogo-local/plan.md` → "Chosen approach…" item 9 e OT-001 — onde fica a guarda e como testar.
3. `packages/core/src/errors.ts` → `OmtError` (TK-001) — códigos de erro.
4. `packages/cli/src/run.ts` → `run` (TK-001) — onde registrar o comando `auth`.

## Exemplos de aceite

- **AC-001 (credencial)**: `CredentialProvider` do `gh` falso devolvendo `gho_TESTE` + primeira resposta com `x-oauth-scopes: repo, workflow` → `omt auth status` mostra conta, origem `gh`, "somente leituras" e aviso de escopo amplo; `gho_TESTE` não aparece em stdout, stderr, arquivos do diretório de dados nem logs.
- **AC-002**: sem `gh` (subprocesso falha) + `omt auth login` com token informado → token gravado no keyring falso; `omt auth status` mostra origem `keyring` sem o token; `omt auth logout` remove.
- **AC-046**: cliente com `fetch` espião + `client.request("POST /user/repos")` ou GraphQL `mutation { … }` → `OmtError("write_blocked")` e o espião registra zero chamadas. GET e `query { … }` passam.
- Manual (representativo, Windows do autor): `omt auth status` com o `gh` real mostra a conta sem exibir token.

## Validação

`npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts packages/cli/test/auth.test.ts`, na raiz. Esperado: todos passando. Mais a verificação manual acima, registrada com `evidence add --executed`.

## Decisões já resolvidas

- Ordem: `gh` → keyring. Nenhuma variável de ambiente com token é lida neste effort.
- A guarda fica no gancho `before request` do Octokit (abaixo de qualquer chamador) e trata GraphQL pelo tipo de operação, não por texto solto.
- Serviço do keyring: `oh-my-tools`, conta `github:<login>`.
- Liberdade local: mensagens exatas, desde que em linguagem simples e sem o token.
