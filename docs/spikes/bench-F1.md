# Bench de escala F1 (TK-017)

Gerado por `npm run bench` (`scripts/bench.ts`) em 2026-12-10. Dados sintéticos e fictícios; nada vai para o diretório de dados real nem para o repositório.

## Máquina

| Item | Valor |
|---|---|
| CPU | AMD Ryzen 7 7800X3D 8-Core Processor (16 logical cores) |
| RAM | 31.1 GiB |
| SO | win32 10.0.26300 x64 |
| Node | v25.2.1 |

## Cenário

- 2000 repositórios falsos (FakeGitHub, em memória): 600 próprios, 1400 com estrela; READMEs e descrições em PT e EN a partir de 25 conceitos, 3 formas de abertura.
- Cada repositório próprio tem 5 skills (T2); resultado: **5000 capacidades** (2000 T1 + 3000 T2).
- 302 objetivos de busca em PT e EN, formas variadas, dois sem resultado esperado. A latência é por chamada `catalog.find({ goal, limit: 10 })`, abrindo o banco a cada chamada, como a CLI.
- Geração do cenário: 0.1 s (fora das medidas).

## O que as medidas incluem e excluem

- **Excluído:** latência de rede real (o transporte é o falso em memória). A rede real é medida no TK-002 e no TK-018.
- **Cliente:** o do produto, como entregue (`createGitHubClient`): uma requisição por vez, sem o espaçamento de 1 s do plugin de throttling entre consultas GraphQL (FD-003, FD-020), com espera de rate limit só até 60 s (FD-013). Nada é subtraído de nenhuma medida.
- Zero LLM: o `fetch` global foi trocado por um que falha e conta; qualquer chamada fora do falso (inclusive a um LLM) seria registrada. Resultado: 0 chamadas externas. Não há cliente de LLM no código do T1.
- O modo híbrido mede o `find` do produto inteiro: a chamada a `indexVectors` antes de cada busca (com o marcador `meta.catalog_version`, catálogo sem mudança só lê duas linhas de `meta`), a incorporação do objetivo, a varredura de cosseno e a fusão.

## Resultados contra as metas

| Meta | Medido | Resultado |
|---|---|---|
| Unchanged incremental sync, 2k repositories: wall time < 30 s | 0.1 s | atingida |
| Unchanged incremental sync: rate-limit points < 50 | 1 points | atingida |
| Initial sync (T1, plus T2 of owned repositories): < 10 min | 153.7 s (3 runs) | atingida |
| Initial sync: zero LLM calls (no request outside the GitHub fake) | 0 foreign requests | atingida |
| find p95 < 150 ms, lexical, 5000 capabilities | 13.8 ms | atingida |
| find p95 < 150 ms, hybrid, 256-d deterministic embedder | 36.2 ms | atingida |
| find p95 < 150 ms, hybrid, blink-multilingual-64M-int8 (256-d) | 48.7 ms | atingida |
| Catalog size is about 5,000 capabilities (4,500 to 5,500) | 5000 | atingida |

### Sync

| Execução | Tempo | Chamadas HTTP | Pontos GraphQL | Modo |
|---|---|---|---|---|
| Inicial (3 execuções retomadas pelo orçamento de 300 pontos / 200 chamadas REST) | 153.7 s | 1243 | 643 | full |
| Sem mudanças | 0.1 s | 1 | 1 | none |

### Latência de `find` (ms)

| Modo | Consultas | p50 | p95 | p99 | máx | Com resultado |
|---|---|---|---|---|---|---|
| Lexical | 302 | 7.4 | 13.8 | 15.7 | 18.9 | 300 |
| Híbrido, embedder determinístico 256-d | 302 | 27.5 | 36.2 | 39.3 | 44.2 | 301 |
| Híbrido, blink-multilingual-64M-int8 (256-d) | 302 | 31.1 | 48.7 | 55.7 | 63.2 | 300 |

### Vetores

| Item | Valor |
|---|---|
| Indexar 5000 capacidades, 256-d determinístico (primeiro `find` híbrido) | 0.1 s |
| Carregar o modelo blink-multilingual-64M-int8 | 0.2 s |
| Indexar 5000 capacidades com blink-multilingual-64M-int8 (256-d) | 0.3 s |
| Vetores 256-d como BLOB Float32 (5000 linhas) | 4.9 MiB |
| `index.db` no fim (com os dois conjuntos de vetores) | 21.3 MiB |
| RSS do processo do bench no fim | 424 MiB |

## Histórico: antes e depois da correção do cliente (FD-020)

| Cliente | Sync inicial (2.000 repositórios, 5.000 capacidades) | Meta SC-003 (< 10 min) |
|---|---|---|
| Antes: plugin de throttling com o grupo `write` espaçado em 1 s (medição de 2026-12-10, `npm run bench -- --throttled` na época) | 642,2 s (643 chamadas GraphQL a ~1 s) | **NÃO atingida** (32 s acima) |
| Depois: cliente do produto atual, requisições em série sem espaçamento (esta execução) | 153.7 s | atingida |

Causa da diferença: o `@octokit/plugin-throttling` 11.0.5 põe toda requisição POST, inclusive consultas GraphQL somente de leitura, no grupo `write` com `minTime` de 1 s. O cliente já recusa qualquer escrita (AC-046), então GraphQL aqui é sempre consulta; o `client.ts` passa a usar grupos em série (um pedido por vez, como o GitHub recomenda) sem espaçamento. O tempo restante é trabalho do sync mais a serialização das requisições. Com 5.000 capacidades o híbrido fica em 36.2 ms (hash) e 48.7 ms (modelo real) de p95, contra 13.8 ms do lexical, com o marcador de versão do catálogo (o `find` não relê nem calcula SHA-256 dos 5.000 textos quando nada mudou). Medidas isoladas do produto: a varredura de cosseno custa ~1 ms e o SHA-256 dos 5.000 textos ~6 ms. Hipótese, não medida por partes: o custo restante do híbrido é ler as 5.000 linhas de BLOB de `vectors` a cada `find` (a CLI abre o banco a cada chamada) e incorporar o objetivo.

## Leitura

Todas as metas foram atingidas com o cliente do produto como entregue.

A decisão de armazenamento está em `docs/adr/ADR-003-storage.md`.

