# S1 — Custo real da sincronização GitHub

> Gerado por `scripts/spikes/s1-github-cost.ts` (TK-002). Só leituras, pelo cliente somente-leitura do TK-003.
> Este arquivo é versionado: traz apenas números agregados, sem nomes de repositórios privados, login ou token.

## Ambiente

- Execução: 2026-12-10T01:38:30.229Z
- Node v25.2.1 (win32 x64); gh version 2.92.0 (2026-04-28)
- Credencial: `gh auth token` (fonte `gh`), nunca gravada
- Conta do autor: 40 repositórios próprios (29 privados), 154 estrelas (1 em repositórios privados)
- Requisições HTTP feitas: 19 (inclui 2 `GET /rate_limit`, que não contam no limite)

## AC-020 — L0, detecção sem mudanças

Uma consulta `DetectChanges(first: 1)` traz `totalCount` de estrelas e de próprios, a primeira estrela por `STARRED_AT DESC`, o primeiro próprio por `PUSHED_AT DESC` e `rateLimit`. Repetida 3 vezes sem mudança entre elas.

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 756 | 1 | 4999 |  |  |
| L0 | DetectChanges #2 | 914 | 1 | 4999 |  |  |
| L0 | DetectChanges #3 | 928 | 1 | 4998 |  |  |

Resultado: **1 chamada GraphQL por detecção**, custo real `rateLimit.cost` = 1 ponto(s); média 866 ms. Limite do AC-020 (≤ 3 chamadas): cumprido.

## AC-011 — L1, reconciliação completa

### Sem o texto do README (OIDs incluídos)

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 5275 | 2 | 4985 |  |  |

Total: 2 chamadas, 2 pontos, 5275 ms. Erro: <html>

### Tamanho de página viável com o texto do README

| first | ok | ms | cost | erro |
| ---: | --- | ---: | ---: | --- |
| 100 | não | 0 |  | <html> |
| 50 | sim | 8322 | 1 |  |

Maior página viável testada: **50**.

### Com o texto do README

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9729 | 1 | 4924 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 8788 | 1 | 4923 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 10686 | 1 | 4922 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 1437 | 1 | 4921 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 4386 | 1 | 4972 |  |  |

Total: 5 chamadas, 5 pontos, 35026 ms.

READMEs: 188 encontrados em `HEAD:README.md`/`HEAD:readme.md`, 6 sem nenhum dos dois; tamanho p50 12786 B, p90 44272 B, máx 231673 B.

### Projeção para ~2000 repositórios

| Modo | Página | Chamadas | Pontos | Tempo estimado |
| --- | ---: | ---: | ---: | ---: |
| Sem README | 100 | 20 | 20 | 53 s |
| Com README | 50 | 40 | 40 | 280 s |

Base: custo médio e tempo médio por página medidos acima, multiplicados pelo número de páginas.

## Requisição condicional (L2, árvore REST)

Repositório público (próprio ou estrela); `GET git/trees/{head}?recursive=1` e a mesma chamada com `If-None-Match`.

| Passo | HTTP | ms | x-ratelimit-remaining | Entradas | truncated |
| --- | ---: | ---: | ---: | ---: | --- |
| GET tree | 200 | 462 | 4866 | 10 | false |
| GET tree + If-None-Match #1 | 304 | 478 | 4866 |  |  |
| GET tree + If-None-Match #2 | 304 | 446 | 4866 |  |  |

`GET /rate_limit` (core.remaining): antes 4867, depois 4866 → consumo 1 para 3 chamadas (2 com 304).

## L3 e forks

- `ReadFiles` (1 repositório, 2 arquivos): 556 ms, custo 1.
- Compare de fork (`ahead_by`): HTTP 200, 676 ms, ahead_by 0, behind_by 138.

## Todas as chamadas

| Nível | Chamada | ms | rateLimit.cost | remaining | HTTP | Nota |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| L0 | DetectChanges #1 | 756 | 1 | 4999 |  |  |
| L0 | DetectChanges #2 | 914 | 1 | 4999 |  |  |
| L0 | DetectChanges #3 | 928 | 1 | 4998 |  |  |
| L1 (no README) | ReconcileStarred(first: 100, withReadme: false) | 0 |  |  |  | error: <html> |
| L1 (no README) | ReconcileOwned(first: 100, withReadme: false) | 5275 | 2 | 4985 |  |  |
| L1 probe | ReconcileStarred(first: 100, withReadme: true) page 1 | 0 |  |  |  | error: <html> |
| L1 probe | ReconcileStarred(first: 50, withReadme: true) page 1 | 8322 | 1 | 4925 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 9729 | 1 | 4924 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 8788 | 1 | 4923 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 10686 | 1 | 4922 |  |  |
| L1 (README) | ReconcileStarred(first: 50, withReadme: true) | 1437 | 1 | 4921 |  |  |
| L1 (README) | ReconcileOwned(first: 50, withReadme: true) | 4386 | 1 | 4972 |  |  |
| L2 | GET git/trees (no ETag) | 462 |  |  | 200 |  |
| L2 | GET git/trees (If-None-Match #1) | 478 |  |  | 304 |  |
| L2 | GET git/trees (If-None-Match #2) | 446 |  |  | 304 |  |
| L3 | ReadFiles (1 repo, 2 files) | 556 | 1 | 4920 |  |  |
| Fork | GET compare (per_page: 1) | 676 |  |  | 200 |  |
