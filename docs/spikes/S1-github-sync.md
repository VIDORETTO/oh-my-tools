# S1 — Custo real da sincronização GitHub

> Gerado por `scripts/spikes/s1-github-cost.ts` (TK-002). Só leituras, pelo cliente somente-leitura do TK-003.
> Este arquivo é versionado: traz apenas números agregados, sem nomes de repositórios privados, login ou token.

## Ambiente

- Execução: 2026-12-08T00:50:30.700Z
- Node v25.2.1 (win32 x64); gh version 2.92.0 (2026-04-28)
- Credencial: `gh auth token` (fonte `gh`), nunca gravada
- Conta do autor: 39 repositórios próprios (28 privados), 149 estrelas (1 em repositórios privados)
- Requisições HTTP feitas: 18 (inclui 2 `GET /rate_limit`, que não contam no limite)

## AC-020 — L0, detecção sem mudanças

Uma consulta `DetectChanges(first: 1)` traz `totalCount` de estrelas e de próprios, a primeira estrela por `STARRED_AT DESC`, o primeiro próprio por `PUSHED_AT DESC` e `rateLimit`. Repetida 3 vezes sem mudança entre elas.

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 945 | 1 | 4999 |  |  |
| L0 | DetectChanges #2 | 680 | 1 | 4998 |  |  |
| L0 | DetectChanges #3 | 1008 | 1 | 4997 |  |  |

Resultado: **1 chamada GraphQL por detecção**, custo real `rateLimit.cost` = 1 ponto(s); média 878 ms. Limite do AC-020 (≤ 3 chamadas): cumprido.

## AC-011 — L1, reconciliação completa

### Sem o texto do README (OIDs incluídos)

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 8088 | 2 | 4996 |  |  |

Total: 2 chamadas, 2 pontos, 8088 ms. Erro: <html>

### Tamanho de página viável com o texto do README

| first | ok | ms | cost | erro |
| ---: | --- | ---: | ---: | --- |
| 100 | não | 0 |  | <html> |
| 50 | sim | 7514 | 1 |  |

Maior página viável testada: **50**.

### Com o texto do README

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 20542 | 1 | 4982 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9927 | 1 | 4993 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9073 | 1 | 4981 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 9114 | 1 | 4980 |  |  |

Total: 4 chamadas, 4 pontos, 48656 ms.

READMEs: 182 encontrados em `HEAD:README.md`/`HEAD:readme.md`, 6 sem nenhum dos dois; tamanho p50 12790 B, p90 44272 B, máx 231673 B.

### Projeção para ~2000 repositórios

| Modo | Página | Chamadas | Pontos | Tempo estimado |
| --- | ---: | ---: | ---: | ---: |
| Sem README | 100 | 20 | 20 | 81 s |
| Com README | 50 | 40 | 40 | 487 s |

Base: custo médio e tempo médio por página medidos acima, multiplicados pelo número de páginas.

## Requisição condicional (L2, árvore REST)

Repositório público (próprio ou estrela); `GET git/trees/{head}?recursive=1` e a mesma chamada com `If-None-Match`.

| Passo | HTTP | ms | x-ratelimit-remaining | Entradas | truncated |
| --- | ---: | ---: | ---: | ---: | --- |
| GET tree | 200 | 467 | 4996 | 10 | false |
| GET tree + If-None-Match #1 | 304 | 541 | 4996 |  |  |
| GET tree + If-None-Match #2 | 304 | 510 | 4996 |  |  |

`GET /rate_limit` (core.remaining): antes 4997, depois 4996 → consumo 1 para 3 chamadas (2 com 304).

## L3 e forks

- `ReadFiles` (1 repositório, 2 arquivos): 602 ms, custo 1.
- Compare de fork (`ahead_by`): HTTP 200, 788 ms, ahead_by 0, behind_by 4.

## Todas as chamadas

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 945 | 1 | 4999 |  |  |
| L0 | DetectChanges #2 | 680 | 1 | 4998 |  |  |
| L0 | DetectChanges #3 | 1008 | 1 | 4997 |  |  |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 8088 | 2 | 4996 |  |  |
| L1 probe | ReconcileStarred(first: 100, withReadme: true) page 1 | 0 |  |  |  | error: <html> |
| L1 probe | ReconcileStarred(first: 50, withReadme: true) page 1 | 7514 | 1 | 4984 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 20542 | 1 | 4982 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9927 | 1 | 4993 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9073 | 1 | 4981 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 9114 | 1 | 4980 |  |  |
| L2 | GET git/trees (no ETag) | 467 |  |  | 200 |  |
| L2 | GET git/trees (If-None-Match #1) | 541 |  |  | 304 |  |
| L2 | GET git/trees (If-None-Match #2) | 510 |  |  | 304 |  |
| L3 | ReadFiles (1 repo, 2 files) | 602 | 1 | 4979 |  |  |
| Fork | GET compare (per_page: 1) | 788 |  |  | 200 |  |
