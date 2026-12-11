# ADR-003 — Armazenamento: `node:sqlite` e vetores em BLOB

- **Status:** Decidido (2026-12-10, TK-017)
- **Rastreia:** FR-021, FR-026, FR-027; SC-002 a SC-004; plano, "Chosen approach" itens 1 a 3, OT-005, OT-008
- **Dados:** [`docs/spikes/bench-F1.md`](../spikes/bench-F1.md), gerado por `npm run bench` (2.000 repositórios, 5.000 capacidades, sintéticos)
- **Relacionados:** ADR-004 (sync incremental), ADR-015 (embeddings e busca híbrida)

## Contexto

O catálogo local é um arquivo SQLite (`index.db`) com busca textual (FTS5) e, desde o ADR-015, vetores. Faltava decidir entre o `node:sqlite` embutido no Node (>= 24.15) e o `better-sqlite3`, e entre vetores em BLOB com cosseno em JS e a extensão `sqlite-vec`, com medidas em escala de F1.

## Medidas (AMD Ryzen 7 7800X3D, 31 GiB, Windows 11, Node 25.2.1; detalhes no relatório)

| Meta | Medido (cliente do produto como entregue, `npm run bench`) | |
|---|---|---|
| Sync sem mudanças, 2 mil repositórios: < 30 s e < 50 pontos | 0,1 s, 1 ponto | atingida |
| Sync inicial T1 (+ T2 dos próprios), 5.000 capacidades: < 10 min, zero LLM | 154 s; 0 chamadas externas | atingida |
| `find` p95 < 150 ms, lexical, 5.000 capacidades | 10 ms | atingida |
| `find` p95 < 150 ms, híbrido 256-d determinístico | 35 ms | atingida |
| `find` p95 < 150 ms, híbrido com `blink-multilingual-64M-int8` | 48 ms | atingida |
| Indexar 5.000 vetores | 0,1 s (hash) / 0,3 s (modelo real) | – |
| Vetores 256-d em BLOB, 5.000 linhas | 4,9 MiB (`index.db` inteiro: 21 MiB com dois conjuntos) | – |

Histórico (FD-020): antes da correção do `client.ts`, o cliente do produto levou 642 s no sync inicial (643 chamadas GraphQL espaçadas ~1 s pelo plugin de throttling) e **não atingia** a meta de 10 min. A correção (consultas GraphQL em série e sem espaçamento; espera de rate limit só até 60 s) leva o mesmo cenário a 154 s com o cliente do produto como entregue; o sync sem mudanças leva 0,1 s e 1 ponto. A espera nunca foi do armazenamento, e isto não muda a decisão abaixo. Detalhes em `docs/spikes/bench-F1.md`.

## Decisão

1. **`node:sqlite`** (módulo embutido), sem `better-sqlite3`. Todas as metas de armazenamento e de busca foram atingidas com folga (lexical 10 ms contra 150 ms), o instalador não compila nem baixa binário nativo, e o projeto já exige Node >= 24.15. O custo aceito: o módulo ainda emite `ExperimentalWarning` e a API pode mudar; o acesso fica atrás de `Store`/`CatalogRepo` (ADR-011), então uma troca futura toca um lugar só.
2. **Vetores como BLOB Float32 na tabela `vectors`, cosseno exato em JS**; **sem `sqlite-vec`**. Com 5.000 vetores de 256 dimensões, a varredura custa ~1 ms isolada; o `find` híbrido inteiro fica em 35 a 48 ms de p95 (depois do marcador `meta.catalog_version` do TK-016; antes dele, com o catálogo relido e conferido a cada busca, eram 87 a 99 ms). A diferença para o lexical (~9 ms) é, por hipótese, a leitura dos 5.000 BLOBs e a incorporação do objetivo, não a conta de similaridade. Uma extensão nativa carregável traria o problema de distribuição (binário por plataforma, carregamento de extensão no Windows e macOS) sem ganho mensurável nesta escala.

## Limite desta decisão

- A decisão do `better-sqlite3` é por suficiência, não por comparação direta: ele não foi instalado nem medido (nada novo entra no projeto sem necessidade). Se o `node:sqlite` falhar uma meta, a primeira comparação a fazer é essa.
- O híbrido está a ~100 ms do teto de 150 ms em 5.000 capacidades (35 a 48 ms de p95), ordem de grandeza de folga. **Gatilho para rever:** p95 híbrido acima de 150 ms ou catálogo acima de ~50 mil capacidades (a leitura dos BLOBs e a varredura crescem linearmente; não foi medido acima de 5.000). A ordem de ataque, antes de pensar em `sqlite-vec`: (1) manter os vetores em memória por processo, (2) só então um índice vetorial. O item de não reler todas as capacidades a cada `find` já foi feito (marcador de versão, TK-016).
- O bench usa dados sintéticos e rede falsa; a latência de rede real é do TK-002 e do TK-018.

## Alternativas rejeitadas

- **`better-sqlite3`:** binário nativo por plataforma (pré-compilado ou compilação local); a vantagem de desempenho não é necessária com as metas atingidas por ampla margem.
- **`sqlite-vec`:** extensão nativa; desnecessária até o catálogo crescer uma ordem de grandeza.
- **Vetores fora do SQLite (arquivo à parte):** dois arquivos para manter consistentes (migração, backup, `omt status`) sem ganho.
