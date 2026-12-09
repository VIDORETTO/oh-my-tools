# ADR-005 — Indexação em tiers (T1/T2/T3) e promoção

- **Status:** Decidido (2026-12-09, spike S2 / TK-012)
- **Rastreia:** FR-004, FR-010, FR-014, FR-015; AC-009; MASTER §12.1
- **Dados:** [`docs/spikes/S2-extraction.md`](../spikes/S2-extraction.md) (leitura real, só leituras: `dev-toolkit` do autor, `modelcontextprotocol/servers`, `anthropics/skills`)

## Contexto

O MASTER propôs três profundidades: T1 (metadados e README, todos os repositórios), T2 (árvore, manifestos e subcapacidades, para o toolkit e os repositórios próprios, com promoção automática de estrelas muito consultadas) e T3 (análise profunda sob demanda). Faltava saber se o T2 por estrutura segmenta bem toolkits reais e quanto custa.

## O que o S2 mediu

- T2 custa, por repositório, 1 árvore REST e 1 leitura GraphQL em lote (de 19 a 29 arquivos, 1 ponto). Três repositórios: 3 REST e 4 pontos GraphQL no total.
- A segmentação por estrutura (sem lista de nomes de pasta) achou as 16 ferramentas do `dev-toolkit`, os 7 servidores do monorepo MCP e as 20 skills do repositório de skills, sem pasta de suporte como capacidade. Duas falhas da primeira medição (uma skill fora de coleção; um kit sem `AGENTS.md`) foram corrigidas e cobertas por testes (ver o relatório, com a ressalva de que o ajuste e a medição usam os mesmos repositórios).

## Decisão

1. **T1 para todos os repositórios; T2 para o toolkit configurado e para os repositórios próprios; T3 só sob demanda (fora do F1).** Como no MASTER.
2. **Promoção no F1 é por configuração:** qualquer repositório, inclusive uma estrela, vira toolkit pela lista `toolkits` do usuário (FR-004) e passa a receber T2. Nada é promovido sozinho no F1.
3. **Promoção automática por consulta fica para o F2.** Não há dado de uso para definir o gatilho (quantas consultas, em que janela); o S2 mediu o custo do T2 por repositório, não o comportamento de consulta. Decidir um número agora seria inventá-lo.
4. **O T2 é versionado por repositório** (`t2_version`): subir `T2_VERSION` reconstrói os cards na sync seguinte, ao custo de uma leitura de árvore por repositório T2, sem esperar commit novo (FD-014).

## Consequências

- O custo do T2 é proporcional ao número de repositórios próprios e toolkits com head novo, não ao número de estrelas.
- Mudar detectores ou o card exige subir `T2_VERSION`; a sync seguinte relê as árvores uma vez.
- O MASTER §23 passa a Decidido pelo TK-018 (esta tarefa não o altera).

## Alternativas rejeitadas

- **T2 em todas as estrelas:** custo proporcional a centenas de repositórios sem sinal de uso.
- **Promoção automática já no F1 com limiar chutado:** sem dados.
