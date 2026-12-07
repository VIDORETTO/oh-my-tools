# Roadmap: oh-my-tools (codinome)

Roadmap candidates are strategic outcomes, not executable tasks. Promote a candidate to an effort only after its next slice meets the readiness contract.

Fases, escopo e critérios de saída detalhados: [`MASTER.md` §20](MASTER.md#20-roadmap-por-fases). Visão e hipóteses: [`docs/project/vision.md`](docs/project/vision.md).

| Candidate | Outcome/hypothesis | Depends on | Priority | State | Promoted effort |
| --- | --- | --- | --- | --- | --- |
| CAND-001 | F0+F1 — Catálogo local pesquisável pela CLI: spikes S1–S3, golden set v0, monorepo, sync GitHub incremental, extração T1/T2, busca híbrida, `omt init/sync/find/show/config/eval`, núcleo como biblioteca (H-001, H-002, H-003) | — | P1 | promoted | 001-catalogo-local |
| CAND-002 | F2 — MVP integrado: spikes S4–S7, servidor MCP com 7 ferramentas, skill universal, gating, preferências por conversa, explicabilidade, auditoria, sync preguiçosa e adaptadores Claude Code → Codex CLI/ChatGPT desktop → OpenCode → Pi/oh-my-pi; 2 semanas de dogfooding (H-004, H-005, H-006) | CAND-001 | P1 | candidate | — |
| CAND-003 | F3 — Lançamento público: nome definitivo (Q-01), npm com provenance, onboarding genérico, empacotamento nativo por harness, docs EN + PT-BR, CI nos 3 SOs, pontos de extensão estáveis, auditoria de generalidade, beta com 3 pessoas externas (H-007) | CAND-002 | P1 | candidate | — |
| CAND-004 | F4 — Análise profunda, ambiente e confiança: pacote T3 com cache por SHA, agente como enriquecedor, perfil de ambiente e compatibilidade, organizações e múltiplas contas, perfis, export/import/purge, políticas por fonte, Gemini CLI | CAND-003 | P2 | candidate | — |
| CAND-005 | F5 — Memória de experiências: eventos completos, feedback natural vira proposta confirmada, experiências entre harnesses, receitas por SO, decaimento e reversibilidade, digest | CAND-004 | P2 | candidate | — |
| CAND-006 | F6 — Inteligência avançada e novas fontes: grafo de capacidades, combinações, lacunas, gerar capacidade no toolkit (C4), pastas locais, gists, GitLab, skills/MCPs instalados, ARD, fallback externo, enriquecimento em lote BYO | CAND-004 | P3 | candidate | — |
| CAND-007 | F7 — Distribuição ampla: MCP remoto (Streamable HTTP + OAuth) para claude.ai e ChatGPT web, persona não técnica, sincronização entre máquinas, Cursor, Copilot, Claude Desktop, marketplaces | CAND-003 | P3 | candidate | — |

## Regras de promoção

- Um candidato vira effort (`specs/NNN-<nome>/`) só quando o effort anterior do qual depende tiver evidência dos critérios de saída, e a primeira fatia do novo effort estiver pronta (contrato aceito, plano pronto).
- Ordem prevista de efforts: `001-catalogo-local` (CAND-001) → `002-mvp-integrado` (CAND-002) → `003-lancamento-publico` (CAND-003); CAND-004..007 em seguida, conforme o dogfooding.
- Resultados dos spikes podem mudar escopo e ordem de CAND-002 em diante; registrar a mudança aqui e no MASTER.md.
