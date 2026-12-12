---
schema: hybrid/ticket
schema_version: 1.0
id: TK-016
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 9
requires: ["TK-007", "TK-013", "TK-015"]
requirement_refs: ["FR-017", "FR-019"]
acceptance_refs: ["AC-012", "AC-013", "AC-017"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/embeddings", "packages/core/src/index/vector.ts", "packages/core/src/index/fusion.ts", "packages/core/src/store/migrations/005_vectors.sql", "packages/core/test/find-hybrid.test.ts", "scripts/spikes/s3-embeddings.ts", "docs/spikes/S3-embeddings.md", "docs/adr/ADR-015-embeddings.md", "packages/cli/src/commands/init.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Sol/Opus", "reasoning_effort": "high", "execution_mode": "new_session", "reason": "Decisão com várias alternativas credíveis (estático, ONNX, só lexical) e retrabalho caro; precisa comparar medições e reconciliar latência, tamanho e Recall antes de implementar."}
last_update: Re-verified with FD-021 lexical floor and golden remap; reviewed by coordinator.
---









# TK-016 — Spike S3, índice vetorial multilíngue e busca híbrida

## Objetivo e limites

Primeiro compara, com o golden set v0 do autor, três opções: (a) Model2Vec estático multilíngue em JS puro, (b) `multilingual-e5-small` via `@huggingface/transformers` 4.3.2, (c) só lexical. Mede Recall@5, MRR, precisão de silêncio, tempo de indexação, latência por consulta e tamanho instalado; decide o ADR-015. Depois implementa o escolhido em `@oh-my-tools/embeddings` (pacote opcional), o `VectorIndex` (BLOB Float32 e cosseno exato), a fusão RRF com o lexical, o retorno ao lexical quando desligado/indisponível e a pergunta de consentimento do download no `omt init`.

Não inclui: `sqlite-vec` (rejeitado nesta escala no plano), API de embeddings remota (opt-in futuro), fast-path do hook (F2).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → AC-012, AC-013, AC-017, FR-017, FR-019, H-003.
2. `specs/001-catalogo-local/plan.md` → "Chosen approach…" itens 3, 4 e 8; OT-006 e OT-012; fontes de embeddings.
3. `packages/core/src/index/search.ts` (TK-006), `packages/core/src/eval/run.ts` (TK-015), `eval/local/golden.toml` (TK-007).
4. `packages/cli/src/commands/init.ts` (TK-013) — onde entra a pergunta do download.

## Exemplos de aceite

- **AC-013**: catálogo fictício com estrela "record your screen and export to GIF" + `find("gravar a tela e gerar GIF")` com o embedder escolhido → no top 5. No teste rápido, o `HashEmbedder` determinístico cobre a fusão; o modelo real roda em `npm run eval:local`.
- **AC-012 (híbrido)**: mesmo exemplo do TK-006 continua passando com a fusão ligada.
- **AC-017**: `@oh-my-tools/embeddings` ausente (import falha) ou `index.vectors = false` → `find` funciona, resultado traz `mode: "lexical"`, sem erro.
- Consentimento: `omt init` pergunta antes de baixar, mostrando tamanho e origem; recusar mantém busca lexical; nada é baixado nos testes.
- Decisão: relatório S3 com a tabela de medições e ADR-015 Decidido; se nenhuma opção vetorial ganhar do lexical, o ADR registra isso e AC-013 volta à planejadora.

## Validação

`npx vitest run packages/core/test/find-hybrid.test.ts packages/core/test/find.test.ts packages/cli/test/init.test.ts` e `npm run eval:local`, na raiz. Esperado: testes passando; `eval:local` com o golden do autor e o embedder escolhido, números no relatório.

## Decisões já resolvidas

- RRF com k = 60 como ponto de partida; piso de relevância recalibrado no golden do autor.
- O núcleo importa o pacote de embeddings dinamicamente (OT-006); modelo em `<data_dir>/models`.
- Mapa de alterações: ligar a fusão em `packages/core/src/index/search.ts` (ponto de ligação do TK-006).
- Liberdade local: dimensão reduzida do Model2Vec, quantização do ONNX, desde que registradas no ADR.
