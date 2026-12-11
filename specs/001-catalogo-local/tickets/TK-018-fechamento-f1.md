---
schema: hybrid/ticket
schema_version: 1.0
id: TK-018
effort: 001-catalogo-local
type: verification
status: done
ticket_revision: 4
requires: ["TK-011", "TK-012", "TK-013", "TK-014", "TK-017"]
requirement_refs: ["FR-024", "FR-029"]
acceptance_refs: ["AC-039", "AC-040"]
spec_revision: 2
plan_revision: 2
owned_areas: ["MASTER.md", "docs/spikes/F1-exit.md"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Sol/Opus", "reasoning_effort": "medium", "execution_mode": "new_session", "reason": "Avaliação independente do critério de saída do F1 e da decisão continuar/parar; contexto novo evita viés de quem implementou."}
last_update: "F1 exit: SC-001..SC-007 met with numbers in docs/spikes/F1-exit.md; recommendation continue; SC-008 (2-week dogfooding) pending post-delivery; CI green on a9aa0d1. Reviewed by coordinator."
---




# TK-018 — Fechamento do F1: critério de saída

## Objetivo e limites

Verifica, com dados reais, o critério de saída do effort: Recall@5 ≥ 0,75 no golden set v0 do autor (SC-001), sincronização real dentro de NFR-03/NFR-04 (SC-002, SC-003), instalação limpa em Windows e Linux (SC-006), spikes e ADRs decididos (SC-005), golden set com ≥ 60 consultas (SC-007). Registra o resultado em `docs/spikes/F1-exit.md` com a recomendação continuar, repensar ou parar (critério da visão) e atualiza o MASTER (§23 status dos ADR-003, 004, 005 e novo ADR-015; histórico).

Não inclui: corrigir falhas encontradas (viram tickets corretivos ou voltam à planejadora), promover o CAND-002 (decisão do autor depois deste relatório).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → "Success criteria" e "Decisions and open questions".
2. `docs/project/vision.md` → "Continue/stop criterion".
3. `docs/spikes/S1-github-sync.md`, `S2-extraction.md`, `S3-embeddings.md`; `docs/adr/` — decisões a refletir no MASTER.

## Exemplos de aceite

- **AC-039 (real)**: `omt eval --golden eval/local/golden.toml --json` → Recall@5, MRR, precisão de silêncio e falhas registradas no relatório.
- **AC-040 (real)**: `omt eval --golden eval/local/golden.toml --min-recall5 0.75` → código 0 se a meta for atingida; senão, o relatório recomenda "repensar" ou "parar" conforme a visão, sem mudar o limiar.
- Sync real: `omt sync` na conta do autor sem mudanças → chamadas, pontos e tempo; `omt sync --full` → tempo da reconciliação.
- Instalação limpa: `npm ci` em Windows e Linux sem toolchain nativa (log da CI, se o repositório remoto existir; senão, registrar como pendente do autor).

## Validação

Na raiz: `omt eval --golden eval/local/golden.toml --min-recall5 0.75 --json`, `omt sync --json`, `npm run bench` e `npm run check`. Esperado: números registrados em `docs/spikes/F1-exit.md`; MASTER atualizado; nenhum critério marcado como atingido sem o número correspondente.

## Decisões já resolvidas

- O golden do autor não entra no repositório público; o relatório publica só as métricas agregadas.
- O SC-008 (uso por duas semanas) é observação pós-entrega e não bloqueia este ticket.
