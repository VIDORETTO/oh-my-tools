---
schema: hybrid/ticket
schema_version: 1.0
id: TK-002
effort: 001-catalogo-local
type: spike
status: done
ticket_revision: 5
requires: ["TK-001", "TK-003"]
requirement_refs: ["FR-008", "FR-009"]
acceptance_refs: ["AC-011", "AC-020"]
spec_revision: 1
plan_revision: 1
owned_areas: ["scripts/spikes/s1-github-cost.ts", "packages/source-github/src/queries", "docs/spikes/S1-github-sync.md", "docs/adr/ADR-004-sync-incremental.md", "fixtures/recorded/public", "fixtures/recorded/private"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Integração com a API real do GitHub e medição de custo por pontos exigem diagnóstico de formatos e limites ainda não observados."}
last_update: "S1 measured on the real account (EV-008, authorized; 18 HTTP requests, ~21 points). Privacy/ADR checks EV-009. Gap: stars without README at page 50 not measured (page 100 failed); recorded in ADR-004 limitations."
---





# TK-002 — Spike S1: custo real da sincronização GitHub

## Objetivo e limites

Mede, na conta real do autor e só com leituras, o custo e o tempo de cada nível da sincronização (L0 detecção, L1 reconciliação, L2 árvore) e define as consultas GraphQL que o TK-004 e o TK-008 vão usar. Saídas: consultas nomeadas em `packages/source-github/src/queries/`, relatório `docs/spikes/S1-github-sync.md`, ADR-004 com status Decidido, e respostas gravadas de repositórios **públicos** em `fixtures/recorded/public/` como oráculo de formato do GitHub falso.

Não inclui: gravar no catálogo, implementar o `SyncEngine`, publicar dados de repositórios privados (vão só para `fixtures/recorded/private/`, ignorada pelo git).

## Leitura em ordem

1. `specs/001-catalogo-local/plan.md` → "Chosen approach…" item 5 e "Technical context" (limites do GitHub) — o desenho a confirmar.
2. `MASTER.md` → §11.2 e §11.3 — técnicas e orçamento estimado.
3. `packages/source-github/src/client.ts` → cliente criado no TK-003 — usar sempre ele (credencial do `gh` e guarda somente-leitura).

## Exemplos de aceite

- **AC-020 (medição)**: catálogo já conhecido + nenhuma mudança na conta → a consulta L0 (contagens, primeira página de estrelas por `STARRED_AT DESC`, primeira de repositórios por `PUSHED_AT DESC`, `rateLimit`) custa no máximo 3 chamadas; o relatório registra `rateLimit.cost` real de cada uma. Oráculo: `rateLimit` devolvido pelo GitHub, não estimativa.
- **AC-011 (medição)**: reconciliação completa da conta do autor (37 próprios, 148 estrelas em dez/2026) → relatório com duração, número de chamadas, custo em pontos, tamanho de página viável com o texto do README e projeção para ~2 mil repositórios.
- **Requisição condicional**: mesma árvore REST pedida duas vezes com `If-None-Match` → registrar se veio 304 e se `x-ratelimit-remaining` mudou.
- Efeito proibido: qualquer token, nome de repositório privado ou dado pessoal em arquivo versionado.

## Validação

`npx tsx scripts/spikes/s1-github-cost.ts --out docs/spikes/S1-github-sync.md`, executado na raiz do projeto, com `gh` autenticado. Esperado: relatório com as três medições acima, consultas em `packages/source-github/src/queries/`, ADR-004 Decidido. Depois: `git check-ignore fixtures/recorded/private/x` (ou inspeção do `.gitignore`, se ainda não houver repositório) e busca por `ghp_|gho_|github_pat_` em `fixtures/` sem resultados.

## Decisões já resolvidas

- Só consultas (`query`) e GET; a guarda do TK-003 recusa o resto.
- Orçamento padrão do plano (300 pontos GraphQL, 200 REST por execução) é hipótese a calibrar aqui; registrar o valor recomendado no ADR-004.
- Liberdade local: formato do relatório, número de repetições das medições.
