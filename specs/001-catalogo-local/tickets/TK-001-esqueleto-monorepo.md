---
schema: hybrid/ticket
schema_version: 1.0
id: TK-001
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 55
requires: []
requirement_refs: ["FR-021", "FR-026", "FR-029"]
acceptance_refs: ["AC-043"]
spec_revision: 2
plan_revision: 2
owned_areas: ["package.json", "tsconfig.base.json", "vitest.config.ts", ".github/workflows/ci.yml", "LICENSE", ".gitignore", "README.md", "packages/core/package.json", "packages/core/src/catalog.ts", "packages/core/src/errors.ts", "packages/core/src/index.ts", "packages/core/src/store/store.ts", "packages/core/src/store/migrations/001_init.sql", "packages/core/src/config/config.ts", "packages/core/src/config/paths.ts", "packages/core/test/errors.test.ts", "packages/cli/package.json", "packages/cli/src/run.ts", "packages/cli/src/bin.ts", "packages/cli/src/commands/registry.ts", "packages/cli/src/commands/find.ts", "packages/cli/test/find-empty.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Luna/Haiku", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Esqueleto com padrões conhecidos (npm workspaces, TS, vitest) e um aceite observável simples; as decisões de stack já estão no plano."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---























































# TK-001 — Esqueleto do monorepo e catálogo vazio

## Objetivo e limites

Entrega o monorepo funcionando de ponta a ponta no menor caminho: `omt find "x" --json` sem catálogo sai com erro tipado e mensagem para rodar `omt init`/`omt sync`, e a biblioteca expõe `createCatalog` com `OmtError` de código estável (AC-043). Cria store com migração 001 (`meta.schema_version = 1`), resolução do diretório de dados por SO com override `OMT_DATA_DIR`, licença Apache-2.0, `.gitignore` com `eval/local/` e `fixtures/recorded/private/`, e CI (Windows e Linux × Node 24.x e 26.x) rodando `npm run check`.

Não inclui: GitHub, sincronização, extração, busca real, `omt init`. Não faz `git init`, commit, push nem cria o repositório remoto (depende do autor).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → FR-021, FR-026, FR-029, AC-043 e "Limits, errors, and compatibility" — contrato de erros e de diretório de dados.
2. `specs/001-catalogo-local/plan.md` → "Technical context", "Modules, interfaces…" (linhas `@oh-my-tools/core`, `core/config`, `core/store`, `@oh-my-tools/cli`) e "Data, compatibility…" — versões, Interfaces e esquema.
3. `MASTER.md` → §9.5 — layout do diretório de dados.

## Exemplos de aceite

- **AC-043**: `OMT_DATA_DIR` apontando para pasta vazia + `createCatalog().find({ goal: "x" })` → lança `OmtError` com `code: "catalog_missing"`; stdout espião continua vazio e `process.exit` não é chamado. Oráculo: spec AC-043.
- **AC-043 (CLI)**: mesma pasta vazia + `run(["find", "x", "--json"], io)` → código de saída diferente de zero, JSON `{ "error": { "code": "catalog_missing", "message": … } }` no stdout, mensagem citando `omt init`. Efeito proibido: criar `index.db` em uma leitura.
- **Compatibilidade (OT-010)**: `index.db` com `schema_version = 99` → `OmtError("catalog_too_new")`.

## Validação

`npm install && npm run check`, executado na raiz do projeto. `check` = typecheck de todos os pacotes + `vitest run`. Esperado: typecheck limpo e os testes de `errors.test.ts` e `find-empty.test.ts` passando. A CI só pode ser observada depois que o autor criar o repositório remoto; até lá registrar como não executada.

## Decisões já resolvidas

- ESM, TS estrito, `module`/`moduleResolution` NodeNext, `engines.node >=24.15.0`, `typescript` 7.0.2, `vitest` 5.1.2, npm workspaces (pnpm está quebrado na máquina do autor).
- `node:sqlite` (`DatabaseSync`) em modo WAL atrás de `Store`; nenhum outro banco.
- Pacotes `private: true` até o F3; nomes `@oh-my-tools/core` e `@oh-my-tools/cli`, bin `omt`.
- Liberdade local: organização interna de arquivos, nomes de scripts auxiliares. Se o TS 7 quebrar alguma ferramenta, fixar a última 5.x/6.x e registrar.

## Contrato técnico

- `createCatalog(options?: { dataDir?: string }) → Catalog`; métodos ainda não implementados lançam `OmtError("not_implemented")`, exceto `find`, que verifica o catálogo.
- `OmtError extends Error` com `code` (string estável) e `hint?`.
- `run(argv, io: { stdout, stderr }, deps?) → Promise<number>`; `bin.ts` só chama `run` com `process` e sai com o código devolvido.
- Comandos registrados em `packages/cli/src/commands/registry.ts` (um comando por arquivo em `commands/`).
- Migrações em `packages/core/src/store/migrations/NNN_nome.sql`, aplicadas em ordem e registradas por nome em uma tabela de controle; `schema_version` = maior número aplicado. Números reservados pelo plano: 002 catálogo (TK-004), 003 FTS (TK-006), 004 aliases (TK-008), 005 vetores (TK-016).
- **Pontos de composição:** `packages/core/src/catalog.ts`, `packages/core/src/index.ts`, `packages/core/src/config/config.ts`, `packages/cli/src/commands/registry.ts` e o `package.json` de cada pacote pertencem a este ticket; os tickets seguintes só acrescentam ligações curtas (um método que delega, um registro, um campo de esquema, uma dependência), sempre em sequência.
