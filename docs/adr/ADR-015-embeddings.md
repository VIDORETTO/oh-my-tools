# ADR-015 — Embeddings multilíngues locais e busca híbrida

- **Status:** Decidido (2026-12-10, spike S3 / TK-016)
- **Rastreia:** FR-017, FR-019; AC-012, AC-013, AC-017; H-003; plano, "Chosen approach" itens 3, 4 e 8; OT-006, OT-012
- **Dados:** [`docs/spikes/S3-embeddings.md`](../spikes/S3-embeddings.md) (catálogo real do autor, 478 capacidades; golden do autor, 81 consultas)
- **Código:** `packages/embeddings/` (`@oh-my-tools/embeddings`), `packages/core/src/index/vector.ts`, `fusion.ts`, `search.ts`, migração `007_vectors.sql`; consentimento em `packages/cli/src/commands/init.ts`

## Contexto

O plano deixou ao S3 a escolha entre (a) Model2Vec estático multilíngue em JS puro, (b) `multilingual-e5-small` via `@huggingface/transformers` 4.3.2 e (c) só lexical, pelo Recall@5 e MRR no golden do autor, tempo de indexação, latência e tamanho instalado. A busca lexical do TK-006 já passava de 0,75 de Recall@5, mas perdia consultas em PT sobre READMEs em EN e quase nunca ficava em silêncio (0,167).

## O que o S3 mediu (passagem = nome, resumo, tópicos)

| Opção | Recall@5 | MRR | Silêncio | Instalado + modelo | Indexar 478 / consulta |
|---|---|---|---|---|---|
| (c) só lexical, como entregue | 0,772 | 0,727 | 0,167 | 0 | – |
| (a) `potion-multilingual-128M` + lexical | 0,825 | 0,626 | 0,792 | 0,3 MB + 506 MB | 0,1 s / 0,1 ms |
| **(a) `blink-multilingual-64M-int8` + lexical** | **0,860** | **0,765** | **0,958** | **0,3 MB + 72 MB** | **0,1 s / 0,1 ms** |
| (b) `multilingual-e5-small` q8 + lexical | 0,807 | 0,739 | 0,792 | 472 MB + 129 MB | 2,1 s / 1,9 ms |

Validação em 2 partes da opção escolhida: 0,861 / 0,766 / 0,958. Medido de novo no produto com `npm run eval:local`: 0,86 / 0,77 / 0,96. Tabela completa, variantes e limites no relatório.

## Decisão

1. **Opção (a): Model2Vec estático em JS puro, modelo `minishlab/blink-multilingual-64M-int8`** (MIT, revisão fixada `6221f95907a4522e78e9e7663ec65bf86edcffa7`, 3 arquivos, 75,6 MB). Carregador próprio em `@oh-my-tools/embeddings` (`model2vec.ts`): `tokenizer.json` pelo `@huggingface/tokenizers` 0.2.0 (JS puro, sem dependências), tabela `safetensors` lida direto (F32, F16 ou I8), média das linhas dos tokens (sem tokens especiais, desconhecidos ignorados, até 512 tokens) e normalização L2. Sem ONNX, sem código nativo.
2. **O que se embute:** nome, resumo e tópicos da capacidade (`capabilityText`), sem o README: com ele, todos os modelos pioraram.
3. **Armazenamento:** tabela `vectors(repo_node_id, path, model, text_sha, dim, data BLOB Float32)`, migração **007** (o plano previa `005_vectors.sql`, mas 005 e 006 já eram do T2). Busca por cosseno exato em JS. `text_sha` é o SHA-256 do texto embutido: o `find` embute de novo só o que mudou e apaga vetores de capacidades que sumiram. Vetores de modelos diferentes nunca se comparam.
4. **Indexação no `find`, não no `sync`:** antes de cada busca híbrida, o núcleo põe o índice vetorial em dia (478 capacidades: 73 ms na primeira vez; depois, só o que mudou). Assim um catálogo sincronizado antes do modelo, ou uma troca de modelo, funciona sem nova sincronização, e o `sync` não depende do pacote opcional. Para isso não pesar a cada busca, a migração 007 mantém um marcador de mudança: gatilhos em `capabilities` (inserir, apagar, mudar nome ou card) incrementam `meta.catalog_version`, e o índice guarda por modelo a versão em que ficou em dia (`meta.vectors_version:<modelo>`). Com as duas iguais, o `find` lê duas linhas de `meta` e segue: sem varredura, sem hash e sem transação de escrita, então nunca espera por uma sincronização em andamento.
5. **Fusão RRF (k = 60)** entre a lista lexical (ordem bm25) e a vetorial; score = RRF × (k + 1) × peso de origem (0,5–1,5) × penalidades de flag, então o peso de origem continua valendo só depois da relevância (FR-019, AC-018, AC-037).
6. **Pisos do modo híbrido** (constantes em `search.ts`, calibradas no golden do autor):
   - lexical: bm25 ≥ `RELEVANCE_FLOOR` (1) **e** cobertura ≥ `HYBRID_COVERAGE` = 0,6 (fração das palavras do objetivo encontradas em algum campo). A cobertura substitui um piso maior de bm25 porque não muda com o tamanho do catálogo;
   - vetor: cosseno ≥ `VECTOR_FLOOR` = 0,35, no máximo `VECTOR_CANDIDATES` = 5 por sentido;
   - objetivo só com palavras vazias: resultado vazio, como no lexical.
   - O `why` ganha `meaning: close to the goal (0.62)` antes da origem quando o item entrou pelo sentido.
7. **Retorno ao lexical (AC-017, OT-006):** o núcleo importa `@oh-my-tools/embeddings` dinamicamente (especificador em variável, fora do grafo estático). `find` fica em `mode: "lexical"`, sem erro, quando `[index] vectors = false` no `config.toml`, quando o import falha, quando o modelo não está instalado ou quando embutir falha. Testes podem injetar um `Embedder` (`HashEmbedder`) ou `embedder: null`.
8. **Piso do modo lexical (FD-021):** sem vetores, um acerto precisa de bm25 ≥ 1 **e** de `LEXICAL_COVERAGE` = 0,25 da soma dos IDF das palavras do objetivo encontrada em nome, resumo ou tópicos (`weightedCoverage` em `search.ts`); a ordem continua por bm25 × peso de origem. No golden do autor: Recall@5 0,772 (igual a antes), MRR 0,726, silêncio 0,750 (antes 0,167). Silêncio ≥ 0,90 só a partir de 0,29, com Recall@5 0,649: o modo lexical fica como modo degradado, abaixo da H-006; o híbrido cumpre (0,958).
9. **Download com consentimento (OT-012):** `omt init` pergunta antes de baixar, mostrando tamanho (76 MB), origem (`https://huggingface.co/minishlab/blink-multilingual-64M-int8`) e licença; recomendação "sim". Recusar, ou falhar o download, mantém a busca por palavras e explica como tentar de novo. `omt init --yes` **não baixa**: é download de terceiro e precisa de uma pessoa concordando; o texto diz como obter o modelo depois. O download vai para uma pasta temporária, confere tamanho e SHA-256 de cada arquivo e só então vira `<data_dir>/models/blink-multilingual-64M-int8`. A pergunta não aparece quando o modelo já está lá, quando o pacote opcional não está instalado ou quando `[index] vectors = false`. Nenhum teste baixa nada.

## Consequências

- Busca híbrida local e offline: ~10 ms por `find` no catálogo do autor, mais ~0,2 s de carga do modelo por processo (aceitável para a CLI; o hook do F2 vai querer um processo que mantenha o modelo carregado).
- 76 MB no data dir, uma vez; o pacote opcional adiciona 0,3 MB de dependências.
- H-003 confirmada no golden do autor: Recall@5 0,86 com consultas em PT e EN.
- O `config.toml` ganha a seção opcional `[index] vectors`; só é escrita quando a pessoa a define (os testes de `omt config --json` comparam o objeto exato).
- `@oh-my-tools/core` declara `@oh-my-tools/embeddings` como dependência par opcional (FD-022); `@oh-my-tools/cli` depende dele, então uma instalação normal da CLI já tem a busca híbrida disponível, e o modelo continua só com consentimento.
- `CreateCatalogOptions` ganha `embedder` e `loadEmbeddings`; `CliDeps` ganha `models` (instalador do modelo, para o `omt init`).

## Pendências para a planejadora

- **Silêncio do modo lexical abaixo da H-006** (0,750 contra 0,90): aceito como modo degradado (FD-021); a busca recomendada é a híbrida.
- **Pisos calibrados nas mesmas 81 consultas.** Reavaliar com `npm run eval:local` quando o golden crescer.
- **`omt config`** ainda não liga/desliga `index.vectors` por comando (só editando o arquivo).

## Alternativas rejeitadas

- **(b) `multilingual-e5-small` via transformers.js 4.3.2:** pior em Recall@5, MRR e silêncio no golden do autor; 472 MB de pacotes com binários nativos (`onnxruntime-node`, `sharp`) mais 129 MB de modelo; indexação 20× mais lenta.
- **(c) só lexical:** perde as consultas em PT sobre READMEs em EN (Recall@5 PT 0,742 contra 0,871) e não resolve AC-013.
- **`potion-multilingual-128M`** (o candidato Model2Vec citado no plano): 506 MB e pior que o `blink` em todas as métricas.
- **Quantização própria ou redução de dimensão:** desnecessárias; a versão int8 oficial do `blink` tem a mesma qualidade da F32 aqui.
- **Piso híbrido por bm25:** números parecidos no conjunto inteiro, mas instável na validação em 2 partes e dependente do tamanho do catálogo.
- **`sqlite-vec`, API de embeddings remota:** fora do escopo (plano).
