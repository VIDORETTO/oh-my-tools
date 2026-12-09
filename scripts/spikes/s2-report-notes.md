Texto fixo do relatório (escrito à mão, junto de `scripts/spikes/s2-extraction.ts`). As tabelas abaixo dele são geradas pelo script a partir do cache local das leituras.

- **Data e ambiente:** 2026-12-09; Windows 11, Node v25.2.1 (fora da faixa LTS do plano), `gh` autenticado como o autor; só leituras, pelo `createGitHubClient`.
- **Repositórios lidos:** `dev-toolkit` do autor (privado; só agregados aqui, nomes em `eval/local/s2-detail.md`), `modelcontextprotocol/servers` (monorepo de servidores MCP, workspaces npm e uv) e `anthropics/skills` (repositório de skills em `skills/`).
- **Custo real das leituras:** 1 árvore REST por repositório e 1 leitura GraphQL (de 19 a 29 arquivos, 1 ponto) por repositório; mais 1 leitura GraphQL para o arquivo que o ajuste pedia no repositório de skills. Total: 3 REST + 4 GraphQL (4 pontos). Árvores de 563 a 2.414 entradas, nenhuma truncada.

## Método

1. O script percorre o mesmo caminho do T2 (`sync/t2.ts`): árvore, manifestos de workspace da raiz, `segment()`, leitura dos arquivos de sinal de cada capacidade, `detectKind()`. Reusa `segment.ts` e `detectors/` sem cópia.
2. **Verdade (capacidades esperadas):** montada por leitura da árvore (uma pasta é capacidade quando tem README ou manifesto próprio e é uma unidade instalável ou citável sozinha), não pela saída do extrator. Para o `dev-toolkit`: 16 pastas (5 em `kits/`, 7 em `skills/`, 4 em `video/`), em `eval/local/s2-truth.json`. **Não foi confirmada pelo autor**; a lista bate com as ~16 do MASTER §12.3.
3. **Métricas:** precisão = achadas que estão na verdade / achadas; cobertura = achadas na verdade / verdade; "pasta de suporte" = capacidade com `docs`, `tests`, `examples`, `assets`, `scripts` etc. no caminho.

## Primeira medição (antes de qualquer ajuste)

| Repositório | Precisão | Cobertura | Observação |
|---|---|---|---|
| `dev-toolkit` (autor) | 100% (16/16) | 100% (16/16) | 2 kits classificados como `reference` |
| `modelcontextprotocol/servers` | 100% (7/7) | 100% (7/7) | todos `mcp-server` |
| `anthropics/skills` | 100% (19/19) | 95% (19/20) | faltou `template/` |

## Ajustes feitos (e por quê)

- **Marcador `SKILL.md` (segment.ts, razão `marker`):** uma pasta com `SKILL.md` próprio é capacidade mesmo fora de coleção. Motivo: `template/SKILL.md` fica na raiz, ao lado de `skills/`, e a raiz não é coleção. Não depende de nome de pasta; ignora pastas ocultas, de dependência e de teste; a capacidade continua dona da subárvore. Testes novos em `segment.test.ts`.
- **`agent-kit` por skills embutidas (detectors/builtin.ts):** README mais 2 ou mais `SKILL.md` aninhados, sem `AGENTS.md`/`CLAUDE.md`, vira `agent-kit`. Motivo: o kit de especificação do autor empacota 10 skills e caía em `reference`. Teste novo em `detectors.test.ts`.
- **`T2_VERSION` 3 e FD-014:** como os detectores mudaram, a versão subiu. A versão passou a ser guardada por repositório (migração 006, `t2_version`) e entra no critério de pendência; com versão diferente o ETag da árvore é ignorado, então o repositório é relido uma vez sem commit novo. Teste novo em `sync-t2.test.ts`.

## Resultado depois dos ajustes

Precisão e cobertura 100% nos três repositórios, nenhuma pasta de suporte como capacidade. Tipos no `dev-toolkit`: skill 8, cli 4, agent-kit 3, reference 1.

## Limites e riscos desta medição

- **Os ajustes foram feitos olhando os mesmos repositórios que medem.** Os 100% finais não são uma medição independente; a primeira tabela é a que vale como medição, e a segunda mostra que os ajustes fecham as duas falhas vistas. Um terceiro repositório não visto seria o teste honesto.
- **Só duas convenções de terceiros**, e as duas muito regulares: em todos os repositórios, 100% dos filhos de cada coleção tinham README ou manifesto. Por isso o limiar de coleção (60%, 50% com nome comum) **não foi exercitado** nem calibrado: continua como está (FD-012).
- A verdade vem de uma leitura de árvore feita pela executora, não do autor, e a classificação de **tipo** (`kind`) não foi rotulada de forma independente; só se mediu a segmentação. O tipo de `kits/agentes-especialistas` (prompts e specs, sem manifesto nem `AGENTS.md`) fica `reference`.
- Árvores truncadas e monorepos com milhares de pastas não apareceram.
