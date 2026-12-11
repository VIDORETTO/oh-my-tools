# Spike S3: embeddings multilíngues locais (TK-016)

Relatório do spike S3, que decide o [ADR-015](../adr/ADR-015-embeddings.md). Script: `scripts/spikes/s3-embeddings.ts`. Só números agregados: as consultas do golden set do autor não aparecem aqui.

- **Data e ambiente:** 2026-12-10; Windows 11 Pro, Node v25.2.1 (fora da faixa LTS do plano), CPU da máquina do autor, sem GPU.
- **Catálogo:** cópia do `index.db` real do autor (o script nunca abre o original), 478 capacidades ativas (193 cards de repositório, 109 skills, 117 referências, 35 bibliotecas, 15 CLIs e outras 9).
- **Golden set:** `eval/local/golden.toml` do autor (TK-007), 81 consultas: 43 em PT, 38 em EN; 57 com resultado esperado e 24 `none` (a busca deve ficar em silêncio).
- **Métricas:** as de `omt eval` (TK-015): Recall@5 e MRR sobre as 57 consultas com esperado; precisão de silêncio sobre as 24 `none`. Os resultados de cada opção passam pela mesma ordenação do produto (peso de origem, penalidade de `suspicious`, 10 resultados por consulta).

## Opções comparadas

| Opção | O que roda | Instalado (pacotes) | Modelo baixado |
|---|---|---|---|
| (c) só lexical | FTS5 bm25 (TK-006) | nada | nada |
| (a) Model2Vec `potion-multilingual-128M` | carregador próprio (~150 linhas) + `@huggingface/tokenizers` 0.2.0 (JS puro, sem dependências) | 0,3 MB | 506 MB (F32) |
| (a) Model2Vec `blink-multilingual-64M` | idem | 0,3 MB | 255 MB (F32) |
| (a) Model2Vec `blink-multilingual-64M-int8` | idem | 0,3 MB | 72 MB (I8) |
| (b) `Xenova/multilingual-e5-small` q8 | `@huggingface/transformers` 4.3.2 (puxa `onnxruntime-node`, `onnxruntime-web`, `sharp`) | 472 MB | 129 MB |

O plano citava o `potion-multilingual-128M`. A Minish publicou em 2026-12-08 o `blink-multilingual-64M` (tabela de 250.000 × 256, MIT), com versão int8 oficial; entrou na comparação por ser da mesma família, menor e, nos benchmarks da Minish, melhor em recuperação multilíngue. Para o e5, consultas e passagens levam os prefixos `query: ` e `passage: `, com pooling médio e normalização.

## Método

1. **Texto embutido por capacidade (passagem):** três variantes. `short` = nome, resumo e tópicos (o que o produto usa); `medium` = `short` + 300 caracteres do README; `full` = `short` + README, até 2.000 caracteres.
2. **Vetor sozinho:** cosseno exato; entram os 5 mais próximos com cosseno ≥ piso.
3. **Híbrido:** RRF com k = 60 entre a lista lexical (ordem bm25) e a vetorial. A lista lexical passa por um piso, em duas formas: piso de bm25 (o `RELEVANCE_FLOOR` de hoje) ou **cobertura** (fração das palavras do objetivo encontradas em algum campo, com bm25 ≥ 1).
4. **Calibração:** para cada opção, os pisos (bm25 1–25, cobertura 0,3–0,75, cosseno 0–0,92, corte vetorial 5/10/20/200) são escolhidos pelo critério Recall@5 + 0,5 × silêncio + 0,25 × MRR. Como a escolha usa as mesmas 81 consultas que medem, cada linha traz também uma **validação em 2 partes**: calibra nas consultas pares e mede nas ímpares, e o contrário; a média das duas é a coluna "2 partes".
5. **Tempos:** indexação = embutir as 478 passagens; consulta = embutir o objetivo + cosseno contra 478 vetores (p50 e p95 de 81 consultas). Carga do modelo medida à parte.

## Resultados (passagem `short`)

| Opção | Pisos escolhidos | Recall@5 (PT / EN) | MRR | Silêncio | 2 partes: R@5 / MRR / silêncio | Indexar 478 | Consulta p50 / p95 | Carga |
|---|---|---|---|---|---|---|---|---|
| (c) lexical como entregue no TK-006 | bm25 ≥ 1 | 0,772 | 0,727 | 0,167 | – | – | – | – |
| (c) lexical atual (FD-021) | bm25 ≥ 1, cobertura IDF ≥ 0,25 | 0,772 | 0,726 | 0,750 | 0,756 / 0,709 / 0,750 | – | – | – |
| (c) lexical, piso bm25 10 (não usado) | bm25 ≥ 10 | 0,789 (0,742 / 0,846) | 0,729 | 0,792 | 0,790 / 0,729 / 0,792 | – | – | – |
| (a) potion-128M, só vetor | cos ≥ 0,40 | 0,772 (0,742 / 0,808) | 0,521 | 0,792 | 0,704 / 0,489 / 0,833 | 0,1 s | 0,1 / 0,2 ms | 1,1 s |
| (a) potion-128M + lexical, piso bm25 | bm25 ≥ 14, cos ≥ 0,50 | 0,772 (0,742 / 0,808) | 0,675 | 0,958 | 0,808 / 0,725 / 0,708 | 0,1 s | 0,1 / 0,2 ms | 1,1 s |
| (a) potion-128M + lexical, cobertura | cob ≥ 0,67, cos ≥ 0,40 | 0,825 (0,806 / 0,846) | 0,626 | 0,792 | 0,738 / 0,611 / 0,833 | 0,1 s | 0,1 / 0,2 ms | 1,1 s |
| (a) blink-64M-int8, só vetor | cos ≥ 0,35 | 0,842 (0,839 / 0,846) | 0,643 | 0,958 | 0,844 / 0,644 / 0,958 | 0,1 s | 0,1 / 0,1 ms | 0,2 s |
| (a) blink-64M-int8 + lexical, piso bm25 | bm25 ≥ 16, cos ≥ 0,35 | 0,877 (0,871 / 0,885) | 0,805 | 0,958 | 0,913 / 0,800 / **0,750** | 0,1 s | 0,1 / 0,1 ms | 0,2 s |
| **(a) blink-64M-int8 + lexical, cobertura (escolhido)** | **cob ≥ 0,6, cos ≥ 0,35, 5 por sentido** | **0,860 (0,871 / 0,846)** | **0,765** | **0,958** | **0,861 / 0,766 / 0,958** | 0,1 s | 0,1 / 0,1 ms | 0,2 s |
| (b) e5-small q8, só vetor | cos ≥ 0,84 | 0,719 (0,645 / 0,808) | 0,623 | 0,458 | 0,616 / 0,540 / 0,542 | 2,1 s | 1,9 / 2,4 ms | 0,4 s* |
| (b) e5-small q8 + lexical, piso bm25 | bm25 ≥ 10, cos ≥ 0,88 | 0,807 (0,774 / 0,846) | 0,739 | 0,792 | 0,702 / 0,681 / 0,958 | 2,1 s | 1,9 / 2,4 ms | 0,4 s* |
| (b) e5-small q8 + lexical, cobertura | cob ≥ 0,3, cos ≥ 0,86 | 0,772 (0,710 / 0,846) | 0,708 | 0,667 | 0,755 / 0,694 / 0,417 | 2,1 s | 1,9 / 2,4 ms | 0,4 s* |

\* Carga com o modelo já em cache; a primeira execução, com o download de 129 MB, levou 4,8 s.

O `blink-multilingual-64M` em F32 (255 MB) deu os mesmos números do int8 em todas as linhas (diferença ≤ 0,003 no MRR): a quantização oficial não custa qualidade aqui.

### Passagem com README

Com o README na passagem, todos os modelos pioram no que importa: o texto longo puxa as médias para as mesmas palavras genéricas. Para o escolhido (blink-int8 + lexical, cobertura), `full` deu Recall@5 0,877, MRR 0,692, silêncio 0,708 (2 partes: 0,842 / 0,724 / 0,708), contra 0,860 / 0,765 / 0,958 em `short`. O `potion-128M` sozinho cai de 0,772 para 0,614 de Recall@5 com `full`. O e5 indexa em 12,3 s com `full` (contra 2,1 s com `short`). Daí a passagem do produto: nome, resumo e tópicos, sem README.

### Sensibilidade do escolhido

Na vizinhança da configuração escolhida (cobertura 0,6, cosseno 0,35, 5 por sentido): cosseno 0,30 sobe o Recall@5 para 0,930 mas derruba o silêncio para 0,750; cosseno 0,40 dá 0,789 / 0,725 / 0,958; cobertura 0,5 dá 0,825 / 0,753 / 0,917; 10 por sentido em vez de 5 dá 0,842 / 0,751 / 0,958. O ponto escolhido é o mais estável na validação em 2 partes.

## Medição no produto (`npm run eval:local`, depois da implementação)

Golden do autor, catálogo real, modelo `blink-multilingual-64M-int8` instalado em `<data_dir>/models` pelo `downloadModel` (75,6 MB, 3,8 s nesta conexão, SHA-256 conferido):

| Recall@5 | MRR | Silêncio | Modo |
|---|---|---|---|
| 0,86 | 0,77 | 0,96 | `hybrid` |

Bate com a linha escolhida do spike. Tempos no processo (`createCatalog` + `find`, catálogo de 478): carga do modelo 201 ms (uma vez por processo); primeiro `find` com a indexação dos 478 vetores 73 ms; `find` híbrido seguinte 9–10 ms, contra 2–3 ms do lexical.

### Nota de 2026-12-11: golden remapeado depois da renomeação do repositório do autor

O autor renomeou `VIDORETTO/dev-toolkit` para `VIDORETTO/oficina` e reorganizou as pastas por categoria; a sincronização seguinte (479 capacidades) mudou 10 ids esperados do golden. O golden foi remapeado para os ids atuais (9 trocas de id; 1 id removido, de uma capacidade que saiu do repositório e cujo sucessor já era esperado na mesma consulta), sem mudar consultas nem intenção; as duas capacidades novas não respondem a nenhuma consulta, e nenhuma consulta `none` passou a ter resposta. Os números acima ficam como registro do spike (cópia de 478). No catálogo atual, com o mesmo código e os mesmos pisos:

| Modo | Recall@5 | MRR | Silêncio |
|---|---|---|---|
| Híbrido (`npm run eval:local`) | 0,860 | 0,745 | 0,958 |
| Lexical (sem modelo) | 0,754 | 0,708 | 0,750 |

A diferença para o spike (MRR 0,765 → 0,745; lexical Recall@5 0,772 → 0,754) vem de 2 consultas e tem uma causa só, de conteúdo: na reorganização, 4 cards do toolkit passaram a ter como primeiro parágrafo do README um link de navegação ("Voltar ao catálogo da área", para `../README.md`), que vira o resumo. Isso põe a palavra "readme" em mais cards (12 → 27 no índice), baixa o peso dela e traz um desses cards para cima de um esperado. Os pisos não foram recalibrados neste golden; o ajuste certo é na extração (ignorar parágrafo que é só link ao montar o resumo), fora deste ticket.

## Conclusões

1. **O vetor ganha do lexical**, e pelo motivo previsto: o Recall@5 em PT sobe de 0,742 (lexical recalibrado) para 0,871; em EN fica em 0,846. H-003 (Recall@5 ≥ 0,75) passa com folga: 0,86.
2. **Model2Vec estático em JS puro (opção a) vence o e5 (opção b)** em qualidade, tamanho instalado (0,3 MB contra 472 MB de pacotes nativos), tempo de indexação (20× mais rápido) e latência; o e5 só se aproxima do lexical quando o piso de cosseno quase o desliga.
3. **`blink-multilingual-64M-int8`** é o modelo: melhor que o `potion-multilingual-128M` em todas as métricas, com 72 MB em vez de 506 MB.
4. **Piso híbrido por cobertura, não por bm25.** O piso de bm25 dá números parecidos no conjunto inteiro, mas é instável na validação em 2 partes (silêncio 0,958 → 0,750) e depende do tamanho do catálogo: o bm25 de um catálogo de 20 capacidades não se compara com o de um de 500 (o piso 10 quebra os testes do catálogo fictício). A cobertura é uma fração e não muda com o tamanho.
5. **Modo lexical (sem modelo): piso de cobertura ponderada (FD-021).** Ver a seção seguinte.

## Modo lexical sem modelo (FD-021)

Sem o modelo (pacote ausente, download recusado, `[index] vectors = false`), o piso de bm25 1 deixava passar quase tudo: silêncio 0,167. O piso de bm25 10 resolve no catálogo do autor, mas depende do tamanho do catálogo (item 4). Foram comparados pisos que são frações, com bm25 ≥ 1 e a ordem por bm25 mantidos, no mesmo catálogo (478) e golden, com 2 partes:

| Piso do lexical | Limiar | Recall@5 | MRR | Silêncio |
|---|---|---|---|---|
| bm25 ≥ 1 (antes) | – | 0,772 | 0,727 | 0,167 |
| cobertura simples (todos os campos, como no híbrido) | 0,34 | 0,684 | 0,658 | 0,833 |
| cobertura simples | 0,5 | 0,579 | 0,544 | 0,958 |
| cobertura em nome/resumo/tópicos | 0,3 | 0,737 | 0,699 | 0,750 |
| cobertura em nome/resumo/tópicos | 0,34 | 0,667 | 0,632 | 0,917 |
| cobertura ponderada por IDF, todos os campos | 0,32 | 0,667 | 0,637 | 0,958 |
| cobertura ponderada por IDF, nome/resumo/tópicos | 0,24 | 0,789 | 0,735 | 0,667 |
| **cobertura ponderada por IDF, nome/resumo/tópicos (escolhido)** | **0,25** | **0,772** | **0,726** | **0,750** |
| cobertura ponderada por IDF, nome/resumo/tópicos | 0,27 | 0,737 | 0,699 | 0,792 |
| cobertura ponderada por IDF, nome/resumo/tópicos | 0,29 | 0,649 | 0,626 | 0,875 |
| cobertura ponderada por IDF, nome/resumo/tópicos | 0,32 | 0,632 | 0,608 | 0,958 |

Validação em 2 partes do escolhido: 0,756 / 0,709 / 0,750 (cobertura simples: 0,685 / 0,658 / 0,833).

**Troca honesta:** nenhum piso só com palavras chega ao silêncio 0,90 (H-006) sem perder Recall@5: o primeiro que chega (0,29) cai para 0,649. O escolhido mantém o Recall@5 de antes (0,772) e leva o silêncio de 0,167 a 0,750. O limiar está à beira de um degrau (0,26 já perde uma consulta), o que fica registrado. Quanto mais rara a palavra, mais ela pesa: um objetivo sobre algo que o catálogo não tem raramente é salvo por uma palavra comum. Peso pelo IDF do próprio catálogo, como uma fração, não muda de escala com o tamanho. Medido no produto (`createCatalog` com `embedder: null`, mesmo catálogo): 0,772 / 0,726 / 0,750.

## Limites desta medição

- **Pisos calibrados nas mesmas 81 consultas que medem.** A validação em 2 partes mostra que a escolha é estável, mas um golden maior ou de outra pessoa seria o teste honesto.
- Golden e catálogo de uma pessoa só, com perfil técnico; as consultas `none` são 24.
- Uma máquina, uma execução por configuração; os tempos são de CPU de desktop.
- O `blink-multilingual-64M` foi publicado dois dias antes desta medição; a revisão está fixada (`6221f95907a4522e78e9e7663ec65bf86edcffa7`) e cada arquivo é conferido por SHA-256.
- O RRF ficou em k = 60, sem ajuste.

## Como reproduzir

```
# cópia do data dir, nunca o original
cp "$APPDATA/oh-my-tools/index.db" <scratch>/index.db
# modelos Model2Vec: config.json, tokenizer.json, model.safetensors de huggingface.co/minishlab/<modelo>
# e5: npm install @huggingface/transformers@4.3.2 numa pasta à parte (baixa o modelo no primeiro uso)
npx tsx scripts/spikes/s3-embeddings.ts --data <scratch> \
  --m2v <models>/potion-multilingual-128M --m2v <models>/blink-multilingual-64M --m2v <models>/blink-multilingual-64M-int8 \
  --e5 <pasta do transformers> --passage short [--grid]
```
