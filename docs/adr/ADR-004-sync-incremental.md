# ADR-004 — Sincronização incremental do GitHub

- **Status:** Decidido (2026-12-08, spike S1 / TK-002)
- **Rastreia:** FR-008, FR-009; AC-011, AC-020; plano, "Chosen approach" item 5
- **Dados:** [`docs/spikes/S1-github-sync.md`](../spikes/S1-github-sync.md) (medição real, só leituras, conta do autor). O ADR foi escrito sobre a execução de 2026-12-08 (39 próprios, 149 estrelas); o S1 foi regenerado em 2026-12-10 e hoje mostra 40 próprios e 153 estrelas. A decisão não muda.
- **Consultas:** `packages/source-github/src/queries/` (`DetectChanges`, `ReconcileStarred`, `ReconcileOwned`, `ReadFiles`; rotas REST `TREE_ROUTE`, `COMPARE_ROUTE`)

## Contexto

O plano propunha polling condicional em níveis (L0 detecção, L1 reconciliação, L2 árvore com ETag, L3 leitura em lote), sem webhooks, com orçamento padrão de 300 pontos GraphQL e 200 chamadas REST por execução, a calibrar no S1. Faltava saber o custo real em pontos, o tamanho de página viável com o texto do README e se uma resposta 304 consome a cota.

## O que o S1 mediu

| Pergunta | Observado |
| --- | --- |
| L0 sem mudanças | 1 chamada `DetectChanges(first: 1)`, `rateLimit.cost` = 1, 0,7–1,0 s (3 repetições) |
| L1 página 100 | Estrelas com `first: 100` falharam (resposta HTML de erro do GitHub, com e sem o texto do README); próprios com `first: 100` sem README passaram (2 pontos, 8,1 s) |
| L1 página 50 com README | Passou: 1 ponto por página, 7,5–20,5 s por página (mediana ≈ 9 s) |
| Reconciliação completa do autor (188 repositórios, com README) | 4 chamadas, 4 pontos, 48,7 s |
| Projeção ~2.000 repositórios | 40 chamadas, ~40 pontos, ~8 min (com README, página 50) |
| Tentativas que falharam | Consumiram pontos: ≈ 11 dos 21 pontos gastos na execução inteira vieram das duas tentativas com `first: 100` (incluindo as repetições automáticas do plugin de retry) |
| `rateLimit.remaining` | Não é monotônico entre respostas (4982 → 4993 → 4981): réplicas diferentes |
| Árvore REST com `If-None-Match` | 200 e depois 304, 304; `x-ratelimit-remaining` ficou igual; `GET /rate_limit` antes e depois: consumo 1 para 3 chamadas. **304 não consome a cota primária** (confirmado) |
| Árvore pelo OID do commit | `git/trees/{commitOid}?recursive=1` funciona; não é preciso resolver o OID da árvore antes |
| `ReadFiles` (1 repositório, 2 arquivos) | 1 ponto, 0,6 s; arquivo ausente vem como `null` |
| Compare de fork (`per_page: 1`) | 200, 0,8 s, `ahead_by`/`behind_by` presentes |
| READMEs | 182 de 188 em `HEAD:README.md` ou `HEAD:readme.md`; 6 sem nenhum dos dois. Tamanho p50 12,8 KB, p90 44 KB, máximo 232 KB |

## Decisão

1. **Polling condicional em níveis, sem webhooks nem GitHub App**, como proposto. O feed de eventos fica só como dica (não usado no F1).
2. **L0 = `DetectChanges(first: 1)`**: uma chamada, 1 ponto. Compara `totalCount` de estrelas e de próprios, a estrela mais recente (`starredAt`, `id`) e o próprio com push mais recente (`pushedAt`, `updatedAt`, OID do HEAD) com o estado salvo. Tudo igual → fim da sincronização (AC-020 cumprido com folga: 1 ≤ 3).
3. **L1 = `ReconcileStarred` / `ReconcileOwned` com `first: 50` e `withReadme: true`.** O texto do README vem junto, sem custo extra em pontos, e alimenta o card T1 sem uma segunda rodada. O incremental para no primeiro item conhecido (estrelas) ou em `pushedAt ≤ última sync` (próprios); a reconciliação completa percorre tudo.
4. **Página adaptativa:** em erro 5xx, timeout ou resposta não JSON, o L1 **não repete a mesma página no mesmo tamanho**; reduz para 25 e segue. Isso exige desligar o retry automático de 5xx para as consultas L1 (o plugin de retry repetiu tentativas que custaram pontos). Implementação: TK-004 (tamanho) e TK-010 (falhas e orçamento).
5. **L2 = árvore REST por OID do commit com ETag** (`TREE_ROUTE` + `If-None-Match`); ETag guardado em `sync_state.etags`. Com o 304 grátis, a verificação de HEAD sem mudança não pesa no orçamento REST.
6. **L3 = `buildReadFilesQuery`**, com aliases por repositório e arquivo e valores em variáveis (nunca interpolados). Lotes de até 50 arquivos por chamada como ponto de partida (não medido acima de 2 arquivos; o TK-009 ajusta).
7. **Forks:** `COMPARE_ROUTE` com `per_page: 1`, base `<dono do pai>:<branch do pai>...<branch do fork>`, cache por `head_oid`.
8. **Orçamento padrão mantido: 300 pontos GraphQL e 200 chamadas REST por execução.** A reconciliação completa de ~2.000 repositórios custa ~40 pontos, então 300 cobre a sincronização inicial grande com margem para falhas, e uma execução típica (L0) usa 1. O orçamento soma `rateLimit.cost` de cada resposta; **não** calcula consumo pela diferença de `remaining`, que oscila entre réplicas.
9. **README:** o L1 procura `HEAD:README.md` e `HEAD:readme.md`. O TK-004 pode acrescentar aliases (`README`, `README.rst`, `Readme.md`) sem custo em pontos: `object(expression:)` não é conexão. O corte de 64 KB do plano fica: o p90 observado é 44 KB.

## Consequências

- Sincronização sem mudanças: 1 chamada e 1 ponto. Inicial do autor: ~50 s; de uma conta com ~2.000 repositórios: ~8 min em segundo plano, ~40 pontos.
- O tempo, não os pontos, é o gargalo do L1: cada página de 50 leva ~9 s. O relatório da sync deve mostrar progresso por página.
- Mudanças que não alteram `totalCount`, a primeira estrela nem o push mais recente (renomear ou arquivar um repositório antigo, editar a descrição de uma estrela) **não aparecem no L0**. Elas entram pela reconciliação completa periódica (diária ou `--full`), como o MASTER §11.2 já previa. O TK-008 valida essa política com o GitHub falso; ordenar os próprios por `UPDATED_AT` no L0 fica como alternativa a testar lá, sem nova medição real.
- O GitHub falso (TK-004) responde às quatro operações pelo nome e às duas rotas REST, no formato de `fixtures/recorded/public/` (só repositórios públicos, login trocado por `fixture-user`).

## Limitações da medição

- Uma única execução, numa única máquina (Windows 11, Node v25.2.1, fora da faixa LTS do plano), em 2026-12-08. Os tempos variam com a carga do GitHub (uma página levou 20,5 s).
- A falha com `first: 100` veio como página HTML; o script não guardou o status HTTP (provavelmente 502/504 por tempo). As estrelas sem README não foram medidas em página de 50, então a projeção sem README da tabela do relatório se apoia só na página de próprios.
- O `ReadFiles` foi medido com 2 arquivos; lotes grandes ficam para o TK-009.

## Alternativas rejeitadas

- **Webhooks ou GitHub App:** não existe webhook para as estrelas do próprio usuário, e exigiria servidor.
- **Feed `/users/{user}/events` como fonte:** atraso e janela limitada; só dica.
- **Página de 100 no L1:** falhou na conta do autor.
- **README só no L3 (L1 sem texto):** economizaria tempo de transferência, mas o texto não custa pontos e evitaria uma rodada a mais; reavaliar se o tempo por página virar problema.
