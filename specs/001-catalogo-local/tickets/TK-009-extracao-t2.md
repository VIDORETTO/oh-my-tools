---
schema: hybrid/ticket
schema_version: 1.0
id: TK-009
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 24
requires: ["TK-008"]
requirement_refs: ["FR-004", "FR-010", "FR-014", "FR-015"]
acceptance_refs: ["AC-009", "AC-010", "AC-025", "AC-044"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/core/src/extract/detectors", "packages/core/src/extract/segment.ts", "packages/core/src/sync/t2.ts", "packages/core/test/extract/detectors.test.ts", "packages/core/test/extract/segment.test.ts", "packages/core/test/fixtures/toolkits", "packages/core/test/sync-t2.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Detectores e segmentação têm tabela de verdade explícita, mas a re-extração seletiva por blob SHA cruza sync, árvore e store."}
last_update: Regression re-run after TK-016 and parallel workers (2026-12-10); changed shared code reviewed by the coordinator.
---
























# TK-009 — Extração T2, toolkit e re-extração seletiva

## Objetivo e limites

Entrega a extração T2 para toolkit(s) e repositórios próprios: árvore pelo `head_oid`, leitura de manifestos e READMEs, detectores determinísticos (registro extensível `Detector`), segmentação de pastas-coleção pela estrutura e uma capacidade por subcapacidade (`gh:<owner>/<repo>#<caminho>`). Configuração de zero, um ou mais toolkits (prioridade alta e T2 obrigatório). Num novo commit, só as capacidades cujos blobs mudaram são re-extraídas.

Não inclui: comandos de uso em `show` (TK-011), ajustes guiados por toolkits reais (TK-012), perguntas do setup (TK-013).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → AC-009, AC-010, AC-025, AC-044, FR-004, FR-010, FR-014, FR-015, e "Limits…" (tamanhos, árvore truncada, binários).
2. `MASTER.md` → §12.1 a §12.3 — tiers, tabela de detectores, segmentação por estrutura.
3. `packages/core/src/sync/engine.ts` (TK-004) e `packages/core/src/sync/incremental.ts` (TK-008) — onde o L2/L3 entra.
4. `packages/source-github/src/queries/` (TK-002) — consultas de árvore e de arquivos em lote.

## Exemplos de aceite

- **AC-009**: toolkit falso com `kits/a/AGENTS.md`+`README.md`, `skills/b/SKILL.md`, `video/c/pyproject.toml` → três capacidades T2 com tipos `agent-kit`, `skill`, `cli` ou `library` conforme o manifesto.
- **AC-010**: fixtures por tipo → `package.json` com `bin` → `cli`; com `exports` sem `bin` → `library`; `pyproject.toml` com `[project.scripts]` → `cli`; `SKILL.md` com frontmatter → `skill`; `server.json` → `mcp-server`; `action.yml` → `github-action`; `Dockerfile` → `docker-app`; só `.md` → `reference`.
- **AC-025**: push no toolkit alterando só `skills/b/SKILL.md` → só `gh:…#skills/b` muda `card_sha`.
- **AC-044**: toolkit fictício com coleções `ferramentas/` e `pacotes/` → subcapacidades encontradas; nenhuma lista fixa de nomes no código.
- Árvore com `truncated: true` → capacidades marcadas `t2_partial`; arquivo binário → ignorado.

## Validação

`npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts`, na raiz. Esperado: todos passando.

## Decisões já resolvidas

- Pasta-coleção: maioria dos filhos diretos com README ou manifesto próprio, ou declarada em workspaces (npm, pnpm, Cargo, uv); nomes comuns só reforçam.
- Leitura de arquivos em lote via GraphQL `object(expression:)` com aliases; árvore via REST com ETag.
- Mapa de alterações: ligar o T2 em `packages/core/src/sync/engine.ts`; campo `toolkits` no esquema de `packages/core/src/config/config.ts` (pontos de composição).
- Liberdade local: limiar de "maioria" (começar em 60%), registrado para o TK-012 calibrar.
