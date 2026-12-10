---
schema: hybrid/ticket
schema_version: 1.0
id: TK-012
effort: 001-catalogo-local
type: spike
status: in_progress
ticket_revision: 5
requires: ["TK-009"]
requirement_refs: ["FR-014", "FR-015"]
acceptance_refs: ["AC-009"]
spec_revision: 2
plan_revision: 2
owned_areas: ["scripts/spikes/s2-extraction.ts", "docs/spikes/S2-extraction.md", "docs/adr/ADR-005-tiers.md", "packages/core/src/extract/segment.ts", "packages/core/src/extract/detectors"]
verification_status: stale
review_status: pending
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "new_session", "reason": "Avaliação independente das heurísticas contra toolkits reais; contexto novo evita confirmar o próprio desenho do TK-009."}
last_update: Evidence invalidated after an input changed.
---





# TK-012 — Spike S2: segmentação em toolkits reais

## Objetivo e limites

Mede a precisão e a cobertura da segmentação e dos detectores no `dev-toolkit` do autor (coleções `kits/`, `skills/`, `video/`, ~16 ferramentas esperadas) e em pelo menos 2 toolkits públicos de terceiros com convenções diferentes. Ajusta heurísticas e limiares se necessário, registra o relatório e decide o ADR-005 (tiers e promoção).

Não inclui: novos tipos de capacidade fora do MASTER §12.2, manifesto `.oh-my-tools.yaml` (F2).

## Leitura em ordem

1. `MASTER.md` → §12.2, §12.3 (exemplo real do `dev-toolkit`) e ADR-005 em §23.
2. `packages/core/src/extract/segment.ts` e `packages/core/src/extract/detectors` (TK-009) — heurísticas e limiar de "maioria".
3. `specs/001-catalogo-local/spec.md` → AC-009 e FR-014/FR-015.

## Exemplos de aceite

- **AC-009 (real)**: catálogo do autor sincronizado → para o `dev-toolkit`, lista de capacidades encontradas × esperadas (rotuladas pelo autor ou pela leitura da árvore), com precisão e cobertura; meta: ≥ 90% das ~16 ferramentas, nenhuma pasta de suporte (ex.: `docs/`, `tests/`) como capacidade.
- Toolkits de terceiros: o relatório traz a mesma tabela para cada um (sugestões, à escolha da executora: um monorepo de servidores MCP e um repositório de skills em `skills/`).
- Ajuste de heurística → testes do TK-009 continuam verdes e um caso novo cobre o ajuste.

## Validação

`npx tsx scripts/spikes/s2-extraction.ts --out docs/spikes/S2-extraction.md` e `npx vitest run packages/core/test/extract`, na raiz, com `gh` autenticado. Esperado: relatório com as tabelas, ADR-005 com status Decidido e MASTER §23 atualizado pelo TK-018.

## Decisões já resolvidas

- Só leituras de repositórios públicos de terceiros e da conta do autor; nada de terceiros é gravado em fixture versionada além de trechos mínimos de manifesto, com licença compatível.
- Liberdade local: escolha dos toolkits de terceiros e do método de rotulagem da verdade.
