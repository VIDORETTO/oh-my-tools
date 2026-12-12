# S1 — Custo real da sincronização GitHub

> Gerado por `scripts/spikes/s1-github-cost.ts` (TK-002). Só leituras, pelo cliente somente-leitura do TK-003.
> Este arquivo é versionado: traz apenas números agregados, sem nomes de repositórios privados, login ou token.

## Ambiente

- Execução: 2026-12-11T01:16:56.753Z
- Node v25.2.1 (win32 x64); gh version 2.92.0 (2026-04-28)
- Credencial: `gh auth token` (fonte `gh`), nunca gravada
- Conta do autor: 40 repositórios próprios (29 privados), 153 estrelas (0 em repositórios privados)
- Requisições HTTP feitas: 19 (inclui 2 `GET /rate_limit`, que não contam no limite)

## AC-020 — L0, detecção sem mudanças

Uma consulta `DetectChanges(first: 1)` traz `totalCount` de estrelas e de próprios, a primeira estrela por `STARRED_AT DESC`, o primeiro próprio por `PUSHED_AT DESC` e `rateLimit`. Repetida 3 vezes sem mudança entre elas.

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 553 | 1 | 4968 |  |  |
| L0 | DetectChanges #2 | 545 | 1 | 4967 |  |  |
| L0 | DetectChanges #3 | 513 | 1 | 4966 |  |  |

Resultado: **1 chamada GraphQL por detecção**, custo real `rateLimit.cost` = 1 ponto(s); média 537 ms. Limite do AC-020 (≤ 3 chamadas): cumprido.

## AC-011 — L1, reconciliação completa

### Sem o texto do README (OIDs incluídos)

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 3872 | 2 | 4928 |  |  |

Total: 2 chamadas, 2 pontos, 3872 ms. Erro: <html>

### Tamanho de página viável com o texto do README

| first | ok | ms | cost | erro |
| ---: | --- | ---: | ---: | --- |
| 100 | não | 0 |  | <html> |
| 50 | sim | 9255 | 1 |  |

Maior página viável testada: **50**.

### Com o texto do README

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9581 | 1 | 4938 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 7018 | 1 | 4903 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 10447 | 1 | 4902 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 1082 | 1 | 4901 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 4913 | 1 | 4900 |  |  |

Total: 5 chamadas, 5 pontos, 33041 ms.

READMEs: 187 encontrados em `HEAD:README.md`/`HEAD:readme.md`, 6 sem nenhum dos dois; tamanho p50 12786 B, p90 44272 B, máx 231673 B.

### Projeção para ~2000 repositórios

| Modo | Página | Chamadas | Pontos | Tempo estimado |
| --- | ---: | ---: | ---: | ---: |
| Sem README | 100 | 20 | 20 | 39 s |
| Com README | 50 | 40 | 40 | 264 s |

Base: custo médio e tempo médio por página medidos acima, multiplicados pelo número de páginas.

## Requisição condicional (L2, árvore REST)

Repositório público (próprio ou estrela); `GET git/trees/{head}?recursive=1` e a mesma chamada com `If-None-Match`.

| Passo | HTTP | ms | x-ratelimit-remaining | Entradas | truncated |
| --- | ---: | ---: | ---: | ---: | --- |
| GET tree | 200 | 403 | 4961 | 10 | false |
| GET tree + If-None-Match #1 | 304 | 401 | 4961 |  |  |
| GET tree + If-None-Match #2 | 304 | 461 | 4961 |  |  |

`GET /rate_limit` (core.remaining): antes 4962, depois 4961 → consumo 1 para 3 chamadas (2 com 304).

## L3 e forks

- `ReadFiles` (1 repositório, 2 arquivos): 449 ms, custo 1.
- Compare de fork (`ahead_by`): HTTP 200, 617 ms, ahead_by 0, behind_by 101.

## Todas as chamadas

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 553 | 1 | 4968 |  |  |
| L0 | DetectChanges #2 | 545 | 1 | 4967 |  |  |
| L0 | DetectChanges #3 | 513 | 1 | 4966 |  |  |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 3872 | 2 | 4928 |  |  |
| L1 probe | ReconcileStarred(first: 100, withReadme: true) page 1 | 0 |  |  |  | error: <html> |
| L1 probe | ReconcileStarred(first: 50, withReadme: true) page 1 | 9255 | 1 | 4939 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9581 | 1 | 4938 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 7018 | 1 | 4903 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 10447 | 1 | 4902 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 1082 | 1 | 4901 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 4913 | 1 | 4900 |  |  |
| L2 | GET git/trees (no ETag) | 403 |  |  | 200 |  |
| L2 | GET git/trees (If-None-Match #1) | 401 |  |  | 304 |  |
| L2 | GET git/trees (If-None-Match #2) | 461 |  |  | 304 |  |
| L3 | ReadFiles (1 repo, 2 files) | 449 | 1 | 4937 |  |  |
| Fork | GET compare (per_page: 1) | 617 |  |  | 200 |  |

## Adendo de 2026-12-10: sync real depois da correção do cliente (FD-003, FD-013, FD-020)

Os números acima (TK-002) ficam como foram medidos. Depois que `packages/source-github/src/client.ts` passou a rodar as requisições em série, sem o espaçamento de 1 s entre consultas GraphQL, e a esperar rate limit só até 60 s, o produto foi executado de ponta a ponta na conta do autor (só leituras, credencial do `gh`, nunca impressa). Mesma conta do S1: 40 repositórios próprios e 153 estrelas, 479 capacidades no catálogo.

| Comando | Modo | Tempo | Chamadas HTTP | Pontos GraphQL | Repositórios gravados | Esperas de rate limit |
|---|---|---:|---:|---:|---:|---|
| `omt sync --json` (nada mudou) | none (L0) | 0,6 s (processo inteiro: 1,9 s) | 1 | 1 | 0 | nenhuma |
| `omt sync --full --json` | full (L1) | 56,8 s (processo inteiro: 58,0 s) | 11 | 10 | 193 | nenhuma |

Leitura: o L0 continua em 1 chamada e 1 ponto (AC-020). A reconciliação completa fez 11 chamadas e 10 pontos, bem abaixo do orçamento de 300 pontos e 200 chamadas REST, e terminou completa, sem pendências. O tempo é quase todo o do próprio GitHub para páginas com README (de 1 a 10 s por página, como o S1 já mostrava); com o espaçamento antigo haveria ainda cerca de 1 s a mais por chamada GraphQL, sem efeito relevante nesta conta pequena. O ganho do ajuste aparece em contas grandes: no bench com 2.000 repositórios falsos, o sync inicial caiu de 642,2 s para 154 s (`docs/spikes/bench-F1.md`).
