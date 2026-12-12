# S4 (reduzido): latência do hook proativo do Claude Code

Data: 2026-12-12. Ticket TK-009 (F2). Meta: NFR-02, p95 < 300 ms por execução do processo real.

## O que foi medido

`node packages/cli/src/hook.ts` como o Claude Code o inicia: um processo novo por prompt, com o JSON do `UserPromptSubmit` no stdin. O tempo é de parede e inclui a partida do Node, o carregamento dos módulos e a busca. Cada cenário roda 30 vezes sobre uma cópia nova do catálogo fictício (`packages/core/test/fixtures/catalog-fictional`) em um diretório de dados temporário; nunca o diretório real do usuário. A primeira execução de cada cenário (aquecimento do cache de disco) não conta.

Máquina: win32 10.0.26300, AMD Ryzen 7 7800X3D (16 threads), 31 GiB, Node v25.2.1.

## Resultado (30 execuções por cenário)

| Cenário | p50 | p95 | máx | imprimiu |
|---|---|---|---|---|
| `node -e 0` (piso do processo) | 25 ms | 27 ms | 32 ms | 0/30 |
| saída antecipada (`on_request`, o padrão) | 56 ms | 58 ms | 74 ms | 0/30 |
| silêncio (`contextual`, pergunta conceitual) | 193 ms | 204 ms | 210 ms | 0/30 |
| cooldown (a busca roda, nada é impresso) | 200 ms | 212 ms | 213 ms | 0/30 |
| sugere (busca, injeção, evento `suggested` gravado) | 204 ms | 212 ms | 218 ms | 30/30 |

**p95 do caminho que sugere: 212 ms, dentro da meta de 300 ms.** O hook só custa isso a quem ligou a proatividade; no padrão (`on_request`) o processo sai em cerca de 58 ms (p95), porque a checagem de preferências é um `readFileSync` do arquivo antes de carregar o `core`.

## Onde vai o tempo

- Piso do Node: cerca de 25 ms.
- Carregar `@oh-my-tools/core` (zod, smol-toml, `node:sqlite`): cerca de 125 ms. É o custo de estar no modo `contextual`/`proactive`; o caminho padrão não o paga.
- Preferências, busca léxica em um catálogo pequeno, formatação e gravação do evento: cerca de 15 a 20 ms.

## Decisões que seguem da medição

- **A busca do hook é só léxica** (`embedder: null`). O modelo de embeddings custaria, pelo spike S3, cerca de 200 ms para carregar e 70 ms para indexar os vetores na primeira busca, o que levaria o p95 a perto de 500 ms. Além disso, uma busca híbrida pode gravar vetores no índice a partir de um processo de hook. Consequência: em português, um prompt só casa se compartilha palavras com o catálogo (resumos, tópicos, notas do usuário); a busca por significado fica a cargo de `find_capabilities`, sob pedido. `decide` aceita um `embedder` injetado, e os testes cobrem o caso híbrido com um embedder de teste, mas o hook instalado não o usa.
- **Limite de 1 s por decisão** (`HOOK_BUDGET_MS`) e `timeout: 5` na configuração do Claude Code: acima disso o hook sai com código 0 e sem saída.
- A busca híbrida real (com o modelo instalado) não foi medida aqui, porque o diretório temporário não tem o modelo e o teste não pode tocar `%APPDATA%\oh-my-tools`. Fica como medida a fazer se se quiser o modo híbrido no hook (TK-010 pode medir no diretório real do autor, com autorização).

## Como repetir

```text
node --no-warnings scripts/hook-latency.ts --runs 30 --report <arquivo>
```
