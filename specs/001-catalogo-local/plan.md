---
schema: hybrid/plan
schema_version: "1.0"
effort_id: 001-catalogo-local
revision: 2
spec_revision: 2
status: ready
---

# Plan: Catálogo local de capacidades

## Summary

Projeto novo (nenhum código existe). O comportamento da spec fica atrás de uma biblioteca TypeScript, `@oh-my-tools/core`, que expõe um `Catalog` (sincronizar, buscar, detalhar, status, configuração). A CLI `omt` é uma camada fina sobre ela. O GitHub entra por um adaptador de fonte em pacote próprio, com um cliente que só faz leituras. Tudo fica em um arquivo SQLite usando o `node:sqlite` embutido no Node (FTS5 já compilado, verificado na máquina do autor), com vetores guardados como BLOB e busca vetorial exata em JavaScript. Os embeddings ficam em um pacote opcional, escolhido no spike S3. Os testes de comportamento usam a Interface pública do `Catalog` com um GitHub falso em memória injetado pelo `fetch`, o que deixa a sincronização determinística e permite contar chamadas à API.

## Technical context

- Language/runtime: TypeScript, ESM, Node.js `>=24.15.0`. Observado na máquina do autor: Node v24.20.0, npm 11.6.2; pnpm quebrado (por isso npm workspaces). Em 2026-12-07 o Node 26 é Active LTS (desde 2026-10-28) e o Node 24 está em Maintenance LTS até 2028-04-30; a CI cobre 24.x e 26.x.
- Dependencies (versões observadas no registro npm em 2026-12-07; fixar no lockfile do TK-001):
  - `@octokit/graphql` 9.0.6, `@octokit/rest` 22.0.1, `@octokit/plugin-throttling` 11.0.5, `@octokit/plugin-retry` 8.1.1 (engines `>=20`).
  - `@napi-rs/keyring` 2.1.2 (cofre do SO com binários pré-compilados).
  - `smol-toml` 1.9.1 (configuração e golden set), `zod` 4.6.7 (esquemas de config, JSON da CLI e golden set).
  - `commander` 15.1.0 (engines `>=22.12.0`), `@clack/prompts` 1.9.0 (perguntas do `omt init`).
  - Dev: `typescript` 7.0.2 (`latest`), `vitest` 5.1.2 (engines `^24 || >=26`), `tsx` 4.23.15 para scripts de spike.
  - Candidatos do S3, só no pacote opcional de embeddings: `@huggingface/transformers` 4.3.2 (puxa `onnxruntime-node` 1.30.0 e `sharp`), `@huggingface/tokenizers` 0.2.x.
  - Descartados neste effort: `better-sqlite3` 13.2.0 e `sqlite-vec` 0.1.9 (ver alternativas).
- Storage/data: `node:sqlite` (`DatabaseSync`), Stability 1.2 (release candidate desde o Node 24.15), modo defensivo ligado por padrão desde o 24.14. Observado no Node 24.20.0: SQLite 3.53.4 com `ENABLE_FTS5`, `ENABLE_RTREE`, `ENABLE_MATH_FUNCTIONS`; o tokenizador `unicode61 remove_diacritics 2` casou "extracao" com "extração"; `loadExtension` disponível com `allowExtension: true`; nenhum aviso de experimental no stderr.
- GitHub: limite primário do GraphQL de 5.000 pontos por hora por usuário; custo ≈ soma das requisições por conexão ÷ 100, mínimo 1, legível em `rateLimit { cost remaining resetAt }`. No REST, uma resposta 304 a requisição condicional autenticada não conta no limite primário. A doc não garante o mesmo para GraphQL. `gh` 2.92.0 observado, autenticado no keyring, com escopos `gist`, `read:org`, `repo`, `workflow`.
- Test command: `npm test` (`vitest run`) e `npm run check` (typecheck + testes): identificados, não executados (o projeto ainda não existe).
- Target/platform: Windows, macOS e Linux. CI em `windows-latest` e `ubuntu-latest`; macOS entra no F3.

Fontes consultadas:

- Node.js `node:sqlite`: [docs v24.12.0](https://nodejs.org/download/release/v24.12.0/docs/api/sqlite.html), [docs beta](https://beta.docs.nodejs.org/sqlite), e verificação local (script em scratchpad, 2026-12-07).
- Calendário do Node: [Evolving the Node.js Release Schedule](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule), [Node v26.0.0](https://nodejs.org/es/blog/release/v26.0.0), [NodeSource: versões LTS/EOL](https://nodesource.com/blog/nodejs-versions-lts-eol-outdated-release-risks).
- GitHub: [limites do GraphQL](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api), [limites do REST](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api), [boas práticas do REST (requisições condicionais)](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).
- Embeddings: [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), [@yaks/model2vec (JSR)](https://jsr.io/@yaks/model2vec), [Model2Vec no PyPI](https://www.pypi.org/project/model2vec/0.3.9), [issue de divergência Node × Python do e5 no transformers.js 2.x](https://github.com/xenova/transformers.js/issues/938).
- sqlite-vec em Node: [@photostructure/sqlite-vec](https://cdn.jsdelivr.net/npm/@photostructure/sqlite-vec@2.1.1/README.md), [issue de carga no Windows (binding Python)](https://github.com/asg017/sqlite-vec/issues/45); `npm view sqlite-vec` mostra binário `sqlite-vec-windows-x64` 0.1.9.
- Registro npm (`npm view`, 2026-12-07): versões e engines listadas acima; o nome `oh-my-tools` já existe (1.0.2); `@oh-my-tools/core` não existe.

## Consumed contract

- Spec: `spec.md`, revision 1 (status accepted).
- Requirements and acceptance refs: FR-001 a FR-029; AC-001 a AC-046; SC-001 a SC-007 (entrega) e SC-008 (observação pós-entrega).

## Modules, interfaces, consumers, and seams

Todos os caminhos e símbolos são **novos**; a pasta do projeto só tem `MASTER.md`, o histórico da conversa, os artefatos Hybrid e este plano.

| Module (pacote/pasta) | Interface para quem consome | Implementação por trás | Consumidores | Seam de teste |
| --- | --- | --- | --- | --- |
| `@oh-my-tools/core` → `catalog` | `createCatalog(options): Catalog` com `sync()`, `find()`, `show()`, `status()`, `config` (get/set/sources); tipos `Capability`, `FindResult`, `SyncReport`; `OmtError` com `code` estável | Compõe config, store, sync, extract, index | CLI agora; MCP e extensões TS (F2) | **Principal:** a Interface `Catalog` com `SourceAdapter` falso ou GitHub falso e diretório de dados temporário |
| `core/config` | `loadConfig()`, `saveConfig()`, `resolveDataDir()`; esquema zod | TOML via `smol-toml`; `%APPDATA%`, `~/Library/Application Support`, `$XDG_DATA_HOME`; override `OMT_DATA_DIR` | catalog, CLI | Unidade com pastas temporárias |
| `core/store` | `Store` com transação por repositório, migrações com `schema_version` | `node:sqlite` em modo WAL | sync, index, catalog | Via `Catalog`; unidade só para migrações |
| `core/sources` | `SourceAdapter`: `detect(state) → ChangeHint`, `reconcile(cursor) → RepoPage`, `listTree(repo, oid)`, `readFiles(repo, paths)`; `CredentialProvider` | Interface pura; registro de adaptadores | sync; `@oh-my-tools/source-github`; adaptador de teste (AC-045) | Adaptador falso em memória |
| `core/sync` | `SyncEngine.run({ full, budget }) → SyncReport` | Níveis L0–L4, orçamento, `sync.lock`, cursor em `sync_state` | catalog | Via `Catalog` com GitHub falso (conta chamadas e custo) |
| `core/extract` | `sanitize(text) → { text, flags }`, `summarizeReadme()`, `Detector` (registro extensível), `segment(tree) → CapabilityCandidate[]`, `buildCard()` | Funções puras, sem dependências externas | sync | Unidade com fixtures de manifestos e READMEs literais |
| `core/index` | `LexicalIndex`, `VectorIndex`, `Embedder` (interface), `search(query) → ranked + why` | FTS5 externo ao conteúdo, bm25 com pesos por campo; cosseno exato sobre BLOB Float32; RRF; piso de relevância; peso de origem limitado | catalog | Via `Catalog.find`; `HashEmbedder` determinístico nos testes de fusão |
| `core/eval` | `runEval(catalog, golden) → { recallAt5, mrr, silencePrecision, failures }` | Parser TOML + zod | CLI `omt eval`, CI | Golden set de exemplo fictício |
| `@oh-my-tools/source-github` | `createGitHubSource({ credentials, fetch? })` implementando `SourceAdapter`; `ghCredentialProvider`, `keyringCredentialProvider` | Octokit com throttling/retry, guarda somente-leitura, consultas GraphQL nomeadas, árvore com ETag, compare de forks | CLI (fiação); spikes | `fetch` injetado servindo o **GitHub falso** (`test/fake-github.ts`) |
| `@oh-my-tools/embeddings` (opcional) | `createEmbedder(kind, { modelDir }) → Embedder` | Escolhido no S3: Model2Vec estático em JS puro e/ou e5-small via transformers.js | core (import dinâmico) | Suíte de avaliação local (lenta), fora da CI padrão |
| `@oh-my-tools/cli` (bin `omt`) | `run(argv, io, deps) → exitCode`; `bin.ts` só chama `run` com dependências reais | `commander`, `Prompter` (clack ou roteirizado), formatadores texto/JSON | Usuário, CI | `run()` em processo com `io` capturado e `deps` falsos; poucos testes de processo real para `sync.lock` |

Símbolos previstos: `createCatalog`, `Catalog`, `OmtError`, `SourceAdapter`, `CredentialProvider`, `Detector`, `Embedder`, `SyncEngine`, `createGitHubSource`, `FakeGitHub`, `run`, `Prompter`, `runEval`.

## Chosen approach and alternatives

1. **Núcleo como biblioteca, CLI fina (ADR-011, decidido).** A CLI não tem lógica de busca nem de sincronização; a paridade é testada (AC-042). Alternativa rejeitada: lógica na CLI e MCP chamando a CLI por subprocesso, que quebraria Pi/oh-my-pi e a latência do F2.
2. **SQLite pelo `node:sqlite` embutido.** Sem binário nativo de terceiros, cumprindo NFR-12; FTS5 e acentos verificados localmente. O `Store` isola a API. Alternativa: `better-sqlite3` 13.2.0, mais madura, porém nativa (pré-compilados por plataforma e versão do Node); fica como plano B se o `node:sqlite` mudar a API ou falhar em algum SO na CI. Decisão final no ADR-003 com os números do TK-017.
3. **Vetores como BLOB Float32 e cosseno exato em JS.** Com 5 mil capacidades e 384 dimensões são cerca de 2 milhões de multiplicações por consulta, alguns milissegundos, dentro do NFR-01. Alternativa: `sqlite-vec` 0.1.9 (há binário Windows x64), que traria uma extensão nativa carregada em tempo de execução sem ganho nesta escala; reavaliar acima de ~20 mil capacidades. Entra no ADR-003.
4. **Embeddings em pacote opcional, escolhidos pelo S3 (ADR-015).** Candidatos: (a) Model2Vec estático multilíngue em JS puro (tokenizador + matriz + média), leve e rápido, bom para o hook do F2; (b) `multilingual-e5-small` via transformers.js 4.3.2, contextual porém com `onnxruntime-node` e `sharp`; (c) só lexical, como linha de base. Critério: Recall@5 e MRR no golden set v0 do autor, tempo de indexação, latência por consulta e tamanho instalado. O modelo é baixado sob consentimento no `omt init` para `<data_dir>/models`; sem ele, a busca é lexical (AC-017).
5. **Sincronização em níveis (ADR-004, proposto).** L0: uma consulta GraphQL com `totalCount` de estrelas e de repositórios próprios, a primeira página de estrelas por `STARRED_AT DESC` e a de repositórios por `PUSHED_AT DESC`, mais `rateLimit`. Se nada mudou, termina (AC-020). L1: paginação até o primeiro item conhecido; reconciliação completa quando a contagem diverge ou com `--full`. L2: `defaultBranchRef.target.oid` e OID do README; árvore REST `git/trees/{oid}?recursive=1` com ETag. L3: conteúdo de manifestos e READMEs alterados por GraphQL `object(expression:)` com aliases, em lote. L4: índices. Forks: `parent` no GraphQL e compare REST `ahead_by`, em cache por `head_oid`. Alternativas: webhooks ou GitHub App (não há webhook para as estrelas do próprio usuário) e feed de eventos (só dica, com atraso).
6. **Identidade (FR-025).** Chave interna `node_id` + caminho; ID público `gh:<owner>/<repo>#<path>`; tabela de aliases guarda IDs antigos após renomeação; mudança de `owner` com o mesmo `node_id` ativa `owner_changed`.
7. **Extração determinística.** Sanitização e resumo do README sem dependência (divisão por títulos, remoção por expressões regulares de comentários HTML, controle, largura zero, imagens, badges e blocos HTML; detecção de padrões de injeção → `suspicious`). Detectores como registro de `Detector` (MASTER §12.2). Pasta-coleção detectada pela estrutura: maioria dos filhos diretos com README ou manifesto próprio, ou declarada em workspaces. Alternativa: parser Markdown completo (`marked`/`remark`), adiado até o S2 mostrar necessidade.
8. **Ranking.** FTS5 bm25 com pesos (nome 10, resumo 5, tópicos 3, README 1) + vetores, fundidos por RRF; piso de relevância calibrado no golden set; peso de origem limitado a 0,5–1,5 (toolkit 1,4, próprio 1,3, estrela 1,0, externo 0,7) aplicado só acima do piso; `suspicious` reduz o score; `why` lista campos e termos que casaram e a origem.
9. **Credenciais.** `gh auth token` por subprocesso (nunca gravado); senão `@napi-rs/keyring`. Um gancho `before request` no Octokit recusa REST diferente de GET/HEAD e GraphQL com operação `mutation` (AC-046). Aviso de escopos amplos lendo `x-oauth-scopes` da primeira resposta.
10. **Configuração e golden set em TOML.** Mesmo parser para tudo; o MASTER citava `golden.yaml`, troca registrada para evitar uma dependência a mais.
11. **Testes em camadas.** GitHub falso em memória como seam principal da sincronização; respostas reais gravadas uma vez no S1 (só repositórios públicos, sem token) servem de oráculo de formato para o falso.

## Data, compatibility, and external dependencies

- **Esquema do catálogo** (`index.db`, versão 1): `meta(schema_version)`, `sources`, `repositories` (`node_id` PK, `full_name`, `owner`, `origin`, flags, `head_oid`, `readme_oid`, `pushed_at`, `starred_at`, `status`), `capabilities` (`id`, `repo_node_id`, `path`, `kind`, `name`, `card` JSON, `card_sha`, `tier`, `flags`, `updated_at`), `capability_aliases`, `evidence`, `vectors(capability_id, model, dim, data BLOB)`, `sync_state(source_id, cursors JSON, etags JSON, counts JSON, last_run, errors JSON, rate JSON)`, `fts_capabilities` (FTS5 externo ao conteúdo). Migrações só para frente, numeradas; versão desconhecida → erro com instrução de reconstrução (spec, Limits).
- **Atomicidade e concorrência:** WAL; uma transação `BEGIN IMMEDIATE` por repositório (metadados, cards, evidências, FTS e vetores juntos); cursor salvo após cada página; `sync.lock` criado com `open(..., 'wx')`, contendo PID e horário, considerado obsoleto se o PID não existir ou passar de 30 min. Leitores usam o snapshot do WAL.
- **Orçamento e limites:** orçamento padrão por execução de 300 pontos GraphQL e 200 chamadas REST (calibrar no S1); throttling do Octokit respeita `retry-after` e `x-ratelimit-reset`; ao esgotar, para e registra pendências (AC-028).
- **Tamanhos:** README truncado em 64 KB por seções; manifestos até 256 KB; árvore com `truncated: true` → `t2_partial`; binários ignorados.
- **Dados privados:** `eval/local/` e `fixtures/recorded/private/` no `.gitignore`; um teste falha se fixtures versionadas contiverem padrões de token (`ghp_`, `gho_`, `github_pat_`) ou nomes de repositórios privados listados em `eval/local/private-names.txt`, quando esse arquivo existir.
- **Nenhuma dependência de rede na busca;** nenhuma telemetria. O download do modelo de embeddings é a única rede fora do GitHub e exige consentimento.

## Verification strategy

Oráculos independentes: estados esperados escritos literalmente nos testes a partir do cenário (nunca recalculados pelo código de produção); contador de chamadas e de custo do GitHub falso; golden sets rotulados por pessoas. Ambiente padrão: Node 24.x, Windows (máquina do autor) e Linux (CI). Comandos identificados, **não executados**.

| AC | Teste ou procedimento | Seam / oráculo |
| --- | --- | --- |
| AC-001, AC-002, AC-046 | `packages/source-github/test/credentials.test.ts`, `read-only.test.ts`; `packages/cli/test/init.test.ts`; manual no Windows com `gh` real (`omt auth status`) | `CredentialProvider` falso; `fetch` espião prova que POST/`mutation` não sai; varredura de arquivos e saída por token |
| AC-003 a AC-006 | `packages/cli/test/init.test.ts`, `config.test.ts` | `Prompter` roteirizado; textos e padrões literais; `Catalog.find` após alternar fonte |
| AC-007, AC-008, AC-011 | `packages/core/test/sync-initial.test.ts` | GitHub falso com conta fictícia; origem e flags literais; contador zero de LLM (nenhum cliente de LLM existe) e relatório da sincronização |
| AC-009, AC-010, AC-044 | `packages/core/test/extract/detectors.test.ts`, `segment.test.ts` | Fixtures de pastas e manifestos com tipo esperado literal |
| AC-012 a AC-019, AC-037 (ranking) | `packages/core/test/find.test.ts` | Catálogo fictício; ordem e campos literais; rede desligada pelo `fetch` que lança erro |
| AC-013 com modelo real | `npm run eval:local` (suíte lenta) | Golden set do autor; fora da CI padrão |
| AC-020 a AC-027, AC-031, AC-032 | `packages/core/test/sync-incremental.test.ts` | Mutações no GitHub falso entre execuções; `card_sha` antes/depois; contador ≤ 3 em AC-020 |
| AC-025 | `packages/core/test/sync-t2.test.ts` | Push no toolkit falso alterando um blob; só aquele `card_sha` muda |
| AC-028 | `packages/core/test/sync-ratelimit.test.ts` | GitHub falso devolve 403 com `retry-after` e depois 200; relógio falso |
| AC-029, AC-030 | `packages/cli/test/sync-process.test.ts` | **Dois processos reais** de Node sobre o mesmo diretório; processo morto no meio de uma página; integridade com `PRAGMA integrity_check` e contagens literais |
| AC-033 a AC-035 | `packages/core/test/show.test.ts`, `packages/cli/test/show.test.ts` | Card esperado literal com `arquivo@sha` |
| AC-036 a AC-038 | `packages/core/test/extract/sanitize.test.ts` | READMEs hostis literais em fixture |
| AC-039 a AC-041 | `packages/core/test/golden.test.ts`, `packages/core/test/eval.test.ts`, `packages/cli/test/eval.test.ts` | Golden set de exemplo com métricas calculadas à mão |
| AC-042, AC-043 | `packages/cli/test/parity.test.ts`, `packages/core/test/errors.test.ts` (TK-001), `packages/core/test/library-errors.test.ts` (TK-017) | Saída de `run(['find', ..., '--json'])` × `catalog.find()`; stdout espião vazio |
| AC-045 | `packages/core/test/source-adapter.test.ts` | Adaptador "pasta de teste" registrado sem tocar no núcleo |
| SC-002 a SC-004 | `npm run bench` (`scripts/bench.ts`) com 2 mil repositórios e 5 mil capacidades sintéticos | Tempo medido e contador do falso; hardware registrado; confirmação de rede real na conta do autor |
| SC-001, SC-007 | `omt eval --golden eval/local/golden.toml` | Golden set rotulado pela executora sobre o catálogo real do autor (spec rev 2) |
| SC-006 | Job de CI com instalação limpa em Windows e Linux sem toolchain nativa | Log do `npm ci` |

Uma falha de teste de comportamento bloqueia o ticket; uma métrica abaixo do limiar em `omt eval` bloqueia o merge (AC-040); número de bench fora da meta reabre o desenho do nível correspondente.

## Change map

| Path | Existing/new | Symbol or section | Purpose | Reference revision |
| --- | --- | --- | --- | --- |
| `package.json`, `package-lock.json` | new | workspaces, scripts `test`, `check`, `bench`, `eval:local` | Monorepo npm | 2026-12-07 |
| `tsconfig.base.json`, `vitest.config.ts` | new | config | TS estrito, ESM, NodeNext | 2026-12-07 |
| `LICENSE`, `.gitignore`, `README.md` | new | Apache-2.0; `eval/local/`, `fixtures/recorded/private/` | FR-029 | 2026-12-07 |
| `.github/workflows/ci.yml` | new | job matriz Windows/Linux × Node 24/26 | FR-029, SC-006 | 2026-12-07 |
| `packages/core/src/catalog.ts`, `errors.ts`, `index.ts` | new | `createCatalog`, `Catalog`, `OmtError` | Interface pública | 2026-12-07 |
| `packages/core/src/config/` | new | `loadConfig`, `saveConfig`, `resolveDataDir` | FR-007, FR-026 | 2026-12-07 |
| `packages/core/src/store/` | new | `Store`, `migrations/001_init.sql` | Persistência | 2026-12-07 |
| `packages/core/src/sources/` | new | `SourceAdapter`, `CredentialProvider` | FR-005 | 2026-12-07 |
| `packages/core/src/sync/` | new | `SyncEngine`, `lock.ts`, `budget.ts` | FR-008 a FR-012 | 2026-12-07 |
| `packages/core/src/extract/` | new | `sanitize`, `summarizeReadme`, `detectors/*`, `segment`, `buildCard` | FR-013 a FR-015, FR-018 | 2026-12-07 |
| `packages/core/src/index/` | new | `LexicalIndex`, `VectorIndex`, `Embedder`, `search`, `why` | FR-016, FR-017, FR-019 | 2026-12-07 |
| `packages/core/src/eval/` | new | `runEval`, esquema do golden set | FR-023 | 2026-12-07 |
| `packages/core/test/**` | new | testes e fixtures fictícias | ACs | 2026-12-07 |
| `packages/source-github/src/` | new | `createGitHubSource`, `queries/*.graphql.ts`, `readOnlyGuard`, credenciais | FR-001 a FR-003, FR-006, FR-009 | 2026-12-07 |
| `packages/source-github/test/fake-github.ts` | new | `FakeGitHub` | Seam da sincronização | 2026-12-07 |
| `packages/embeddings/src/` | new | `createEmbedder` | FR-017 (pós-S3) | 2026-12-07 |
| `packages/cli/src/` | new | `run`, `bin.ts`, `commands/*`, `Prompter` | FR-007, FR-020, FR-022, FR-023 | 2026-12-07 |
| `scripts/spikes/s1-github-cost.ts`, `s3-embeddings.ts`; `scripts/bench.ts` | new | scripts de medição | SC-002 a SC-005 | 2026-12-07 |
| `eval/golden.example.toml` | new | golden set fictício público | CI de qualidade | 2026-12-07 |
| `eval/local/golden.toml` | new (ignorado pelo git) | golden set v0 do autor | FR-024, SC-001, SC-007 | 2026-12-07 |
| `docs/spikes/S1-github-sync.md`, `S2-extraction.md`, `S3-embeddings.md` | new | relatórios dos spikes | SC-005 | 2026-12-07 |
| `docs/adr/ADR-003-*.md`, `ADR-004-*.md`, `ADR-005-*.md`, `ADR-015-embeddings.md` | new | ADRs decididos | SC-005 | 2026-12-07 |
| `MASTER.md` | existing | §16.2 (`omt status`), §19.1 (TOML), §23 (status dos ADRs) | Manter o master coerente | v0.2 |

## Derived technical obligations

- **OT-001** → FR-001/AC-046: a guarda somente-leitura fica no gancho de requisição do Octokit, abaixo de qualquer chamador, e é testada com uma tentativa real de POST e de `mutation`.
- **OT-002** → FR-012/AC-029, AC-030: a verificação de concorrência e de interrupção usa dois processos reais; chamadas sequenciais no mesmo processo não comprovam o critério.
- **OT-003** → FR-008/AC-020, SC-002: o número de chamadas e o custo vêm do contador do GitHub falso e do `rateLimit.cost`, nunca de logs.
- **OT-004** → FR-024, FR-029: fixtures versionadas são fictícias ou de repositórios públicos sem token; o teste de varredura de segredos roda na CI.
- **OT-005** → FR-021/AC-042: a CLI obtém resultados só pela Interface `Catalog`; o teste de paridade compara a saída JSON inteira.
- **OT-006** → FR-017/AC-017: o núcleo importa `@oh-my-tools/embeddings` dinamicamente; um teste roda a busca com o import falhando.
- **OT-007** → FR-028/AC-044: um teste falha se `packages/*/src` contiver identificadores do autor (conta, toolkit, caminhos de usuário); nomes de coleções não entram em listas fixas.
- **OT-008** → FR-026: os testes nunca usam o diretório de dados real; `OMT_DATA_DIR` aponta para pasta temporária.
- **OT-009** → FR-025/AC-023: renomeação grava o alias antes de atualizar o ID público, na mesma transação.
- **OT-010** → spec (Limits, compatibilidade): o catálogo grava `schema_version`; abrir versão maior que a conhecida gera `OmtError('catalog_too_new')`.
- **OT-011** → SC-005: cada spike termina com relatório em `docs/spikes/` e ADR com status Decidido; o MASTER §23 é atualizado na mesma fatia.
- **OT-012** → FR-017, ADR-015: o download do modelo pede consentimento, mostra tamanho e origem, e grava o modelo em `<data_dir>/models`; nada é baixado nos testes da CI.

## Fatias iniciais e marcos

Contagem inicial: **18 tickets**, criados pelo `hybrid-slice`. Comandos de validação identificados, **não executados**; rodam a partir da raiz do projeto.

| Ticket | Fatia | Requires | FR / AC | Validação |
| --- | --- | --- | --- | --- |
| TK-001 | Esqueleto: monorepo npm, TS, vitest, licença, CI, `createCatalog` + store vazio, `omt find --json` sem catálogo → erro tipado | — | FR-021, FR-026, FR-029 / AC-043 | `npm run check` |
| TK-002 | Spike S1: custo real da sincronização na conta do autor; grava respostas públicas para o oráculo de formato; ADR-004; usa o cliente somente-leitura do TK-003 | TK-001, TK-003 | FR-008, FR-009 / AC-020, AC-011 | `npx tsx scripts/spikes/s1-github-cost.ts` + relatório |
| TK-003 | Credenciais (`gh`, keyring), aviso de escopo, guarda somente-leitura, `omt auth` | TK-001 | FR-001 / AC-001, AC-002, AC-046 | `npx vitest run packages/source-github/test/credentials.test.ts packages/source-github/test/read-only.test.ts` |
| TK-004 | GitHub falso + sincronização inicial T1 (próprios, estrelas, flags, forks) | TK-002, TK-003 | FR-002, FR-003, FR-006, FR-013, FR-025, FR-027 / AC-007, AC-008, AC-011 | `npx vitest run packages/core/test/sync-initial.test.ts` |
| TK-005 | Sanitização e flag `suspicious`, ligada à montagem do card | TK-004 | FR-018 / AC-036, AC-037, AC-038 | `npx vitest run packages/core/test/extract/sanitize.test.ts` |
| TK-006 | Busca lexical, `omt find` com motivos, piso, peso de origem, `--json`, offline | TK-004, TK-005 | FR-016, FR-019, FR-020 / AC-012, AC-014 a AC-016, AC-018, AC-019, AC-037 | `npx vitest run packages/core/test/find.test.ts` |
| TK-007 | Formato e parser do golden set + golden set v0 (rascunho a partir do catálogo real do autor, rótulos da executora, spec rev 2) | TK-004 | FR-023, FR-024 / AC-041 | `npx vitest run packages/core/test/golden.test.ts` + golden set v0 rotulado pela executora |
| TK-008 | Sincronização incremental e `omt status` | TK-004 | FR-008, FR-009, FR-011, FR-025 / AC-020 a AC-024, AC-026, AC-027, AC-031, AC-032 | `npx vitest run packages/core/test/sync-incremental.test.ts` |
| TK-009 | Extração T2: árvore, manifestos, detectores, segmentação, toolkit, re-extração seletiva | TK-008 | FR-004, FR-010, FR-014, FR-015 / AC-009, AC-010, AC-025, AC-044 | `npx vitest run packages/core/test/extract packages/core/test/sync-t2.test.ts` |
| TK-010 | Robustez: lock, limite de taxa, interrupção, orçamento | TK-008 | FR-012 / AC-028, AC-029, AC-030 | `npx vitest run packages/core/test/sync-ratelimit.test.ts packages/cli/test/sync-process.test.ts` |
| TK-011 | `omt show` em três níveis com evidência | TK-009 | FR-022 / AC-033, AC-034, AC-035 | `npx vitest run packages/core/test/show.test.ts packages/cli/test/show.test.ts` |
| TK-012 | Spike S2: segmentação no `dev-toolkit` e em 2 toolkits de terceiros; ajustes; ADR-005 | TK-009 | FR-014, FR-015 / AC-009 | relatório `docs/spikes/S2-extraction.md` + `npx vitest run packages/core/test/extract` |
| TK-013 | Setup em linguagem simples: `omt init`, `omt config`, fontes reversíveis, toolkit opcional | TK-003, TK-006, TK-009 | FR-004, FR-007 / AC-001, AC-003 a AC-006 | `npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts` |
| TK-014 | Interface de adaptador de fonte e generalidade | TK-009 | FR-005, FR-028 / AC-044, AC-045 | `npx vitest run packages/core/test/source-adapter.test.ts packages/core/test/generality.test.ts` |
| TK-015 | `omt eval` e golden set de exemplo na CI | TK-006, TK-007 | FR-023 / AC-039, AC-040 | `npx vitest run packages/core/test/eval.test.ts packages/cli/test/eval.test.ts` |
| TK-016 | Spike S3 + índice vetorial multilíngue + RRF + fallback + consentimento do download no `omt init`; ADR-015 | TK-007, TK-013, TK-015 | FR-017, FR-019 / AC-012, AC-013, AC-017 | `npx vitest run packages/core/test/find-hybrid.test.ts packages/core/test/find.test.ts packages/cli/test/init.test.ts` + `npm run eval:local` |
| TK-017 | Paridade biblioteca × CLI, erros tipados, bench de escala; ADR-003 | TK-010, TK-016 | FR-021, FR-026, FR-027 / AC-042, AC-043 | `npx vitest run packages/cli/test/parity.test.ts packages/core/test/library-errors.test.ts` + `npm run bench` |
| TK-018 | Fechamento do F1: eval do autor, sync real medida, instalação limpa, MASTER atualizado | TK-011, TK-012, TK-013, TK-014, TK-017 | FR-024, FR-029 / AC-039, AC-040 | `omt eval --golden eval/local/golden.toml` + `npm run bench` + CI verde |

Marcos:

- **M1 — Dados reais no catálogo (primeiro marco):** TK-001 a TK-004. Demonstração: `omt sync` monta o catálogo T1 a partir da conta do autor, com os números do S1 registrados.
- **M2 — Pesquisável:** TK-005, TK-006, TK-007. `omt find` lexical no catálogo real; golden set v0 rotulado.
- **M3 — Atualizado, profundo e robusto:** TK-008 a TK-012.
- **M4 — Configurável e genérico:** TK-013, TK-014.
- **M5 — Qualidade medida e critério de saída:** TK-015 a TK-018.

TK-005 e TK-007 podem correr em paralelo depois do TK-004; TK-010, TK-011, TK-012 e TK-014 são independentes entre si depois do TK-009/TK-008, mas tocam `packages/core/src/sync` e `extract`: serializar quando as áreas se sobrepuserem.

## Risks and gates

- **G2 (este plano):** passa. Abordagem, alternativas, seams, oráculos, comandos e obrigações estão definidos; nenhuma decisão de comportamento ficou escondida aqui.
- **Bloqueios externos para o G3 de alguns tickets:**
  - Repositório público no GitHub e `git init` dependem do autor; sem ele, o TK-001 entrega tudo localmente, mas a evidência de CI (FR-029, SC-006) fica pendente. Commit e push só quando o autor pedir.
  - O golden set v0 (TK-007) precisa de tempo do autor para rotular cerca de 60 consultas; bloqueia TK-016 e TK-018.
  - O S1 (TK-002) lê a conta real do autor pelo `gh`; respostas de repositórios privados não saem da pasta ignorada.
- **Incertezas técnicas e saídas:**
  - `node:sqlite` ainda é release candidate: o `Store` isola a API; plano B `better-sqlite3`.
  - TypeScript 7.0.2 (compilador nativo) é recente: se alguma ferramenta não for compatível, fixar a última 5.x/6.x só para o typecheck.
  - transformers.js puxa `onnxruntime-node` e `sharp`: por isso o pacote de embeddings é opcional e o Model2Vec em JS puro é candidato.
  - Fidelidade do GitHub falso: o teste de formato contra respostas reais gravadas no S1 reduz o risco; divergência encontrada vira correção do falso antes de seguir.
  - O 304 sem custo vale para REST autenticado; para GraphQL não há garantia documentada, então o L0 é medido por `rateLimit.cost` no S1.
  - O nome `oh-my-tools` já existe no npm: não afeta este effort (nada é publicado), mas reforça o Q-01 antes do F3.
- **Evidência exigida no G3/G4:** testes de comportamento passando por ticket; para AC-029/AC-030, processos reais; para SC-001 a SC-004, números do `omt eval` e do bench com ambiente registrado; para AC-001/AC-002, uma verificação manual no Windows com `gh` real.
