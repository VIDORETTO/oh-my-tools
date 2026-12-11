# Fechamento do F1: critério de saída (TK-018)

Avaliação independente do effort `001-catalogo-local` contra os critérios de sucesso da spec (SC-001 a SC-008) e o critério continuar/parar da visão (`docs/project/vision.md`). Feita por quem não implementou o effort. Nenhum critério foi marcado como atingido sem o número correspondente.

- **Data:** 2026-12-10, das 22h às 23h (UTC−3), ou 2026-12-11T01:30Z a 02:30Z.
- **Commit avaliado:** `bbe6efc` (branch `feat/catalog-m1-m3`, PR #1).
- **Privacidade:** o golden do autor (`eval/local/golden.toml`) é ignorado pelo git. Aqui só aparecem métricas agregadas, sem consultas, ids ou nomes de repositórios privados. Nenhum token foi impresso.
- **Escopo:** este relatório só mede e recomenda. Falhas viram tickets corretivos, e promover o CAND-002 é decisão do autor.

## Máquina

| Item | Valor |
|---|---|
| CPU | AMD Ryzen 7 7800X3D, 8 núcleos (16 lógicos) |
| RAM | 31,1 GiB |
| SO | Windows 11 Pro, 10.0.26300 x64 |
| Node | v25.2.1 (o projeto exige ≥ 24.15; a CI cobre 24.x e 26.x) |
| `gh` | 2.92.0 |
| Conta GitHub | a do autor: 40 repositórios próprios, 153 estrelas, 479 capacidades no catálogo (193 T1, 286 T2) |

## Resultado por critério

| SC | Meta | Medido | Fonte | Status |
|---|---|---|---|---|
| SC-001 | Recall@5 ≥ 0,75 e MRR medido no golden v0 | **Recall@5 0,860** (49/57), **MRR 0,748**, silêncio 0,958 (23/24); modo híbrido | `omt eval` real (abaixo) | **atingido** |
| SC-002 | Sync sem mudanças < 30 s e < 50 pontos, ~2 mil repositórios | Bench, 2.000 repositórios simulados: **0,1 s, 1 ponto**. Conta real: **0,63 s e 0,71 s, 1 chamada, 1 ponto** (processo inteiro: 1,9 s) | `npm run bench`; `omt sync --json` | **atingido** |
| SC-003 | Indexação inicial T1 < 10 min para ~2 mil repositórios, zero tokens de LLM | Bench, 2.000 repositórios e 5.000 capacidades: **153,5 s**, **0 chamadas externas**. Conta real, do zero: **77,6 s** (193 repositórios, 479 capacidades, 73 chamadas, 33 pontos) | `npm run bench`; `omt sync --json` em data dir vazio | **atingido** |
| SC-004 | `omt find` p95 < 150 ms, 5 mil capacidades, sem rede | p95 **10,1 ms** lexical, **48,0 ms** híbrido com o modelo real e 36,9 ms com o embedder determinístico | `npm run bench` | **atingido** |
| SC-005 | S1, S2 e S3 com dados; ADR-003, 004, 005 e o de embeddings em Decidido | Os três relatórios trazem dados. ADR-003, ADR-004, ADR-005 e ADR-015 estão em "Decidido" em `docs/adr/`; o MASTER §23 foi atualizado por este ticket | leitura de `docs/spikes/`, `docs/adr/` | **atingido** (com ressalva de consistência, abaixo) |
| SC-006 | Instalação limpa em Windows e Linux sem compilação nativa | `npm ci` passou nos 4 jobs: ubuntu e windows, Node 24.x e 26.x, 86 a 88 pacotes em 4 a 7 s. Nenhum pacote compilou (o único script de instalação, o `postinstall` do `esbuild`, dependência de desenvolvimento do `tsx`, ficou só no aviso e não rodou) | CI run 48690916627 | **atingido** para a instalação. A CI como um todo falhou num job, ver abaixo |
| SC-007 | Golden v0 com ≥ 60 consultas, PT e EN, ~30% `none`, rotulado pela executora | **81 consultas**: 43 PT, 38 EN; 57 com esperado (31 PT, 26 EN), **24 `none` (29,6%)** | contagem sobre `eval/local/golden.toml` | **atingido** |
| SC-008 | Uso real por duas semanas; útil em ≥ metade das buscas aplicáveis | não medido | observação pós-entrega | **pendente** (não bloqueia este ticket) |

### SC-001 em detalhe

| Modo | Recall@5 | MRR | Silêncio | Falhas | Código de saída |
|---|---|---|---|---|---|
| Híbrido, como o autor usa (`blink-multilingual-64M-int8` instalado) | 0,860 | 0,748 | 0,958 | 9 | 0 |
| Híbrido com `--min-recall5 0.75` | 0,860 | 0,748 | 0,958 | 9 | **0** (meta atingida) |
| Só lexical (`[index] vectors = false` numa cópia do data dir), referência | 0,772 | 0,726 | 0,750 | 19 | 0 |

- Por idioma, no híbrido: Recall@5 PT 0,871 (27/31), EN 0,846 (22/26).
- As 9 falhas do híbrido: 8 consultas com esperado fora do top 5 (4 PT, 4 EN; em 6 delas a busca ficou em silêncio) e 1 consulta `none` com resposta. O custo do silêncio alto aparece aqui: os pisos trocam algum recall por não sugerir nada.
- A mesma medição, repetida depois do `omt sync --full`, deu números idênticos.
- O modo lexical medido hoje (0,772 / 0,726) fica um pouco acima do registrado na nota de 2026-12-11 do S3 (0,754 / 0,708). O catálogo foi reconciliado depois daquela nota. A diferença é de 1 consulta e não muda nenhuma conclusão.

### Peso da calibração no mesmo golden

Os pisos da busca híbrida (cobertura 0,6, cosseno 0,35, 5 por sentido) e o piso do modo lexical (cobertura IDF 0,25) foram escolhidos nas mesmas 81 consultas que medem o SC-001. Além disso, o golden foi escrito e rotulado pela executora (decisão do autor, spec rev 2) sobre o catálogo de uma pessoa só. Daí, minha leitura:

1. **O Recall@5 ≥ 0,75 não depende da calibração.** A busca lexical como entregue no TK-006, antes de qualquer piso ajustado (bm25 ≥ 1), já dava 0,772. A validação em 2 partes do S3 (calibra nas pares, mede nas ímpares e vice-versa) dá 0,861 para o híbrido escolhido. A margem sobre a meta é de 6 consultas: 49 acertos, e 43 bastariam.
2. **O que a calibração comprou foi o silêncio** (0,167 → 0,958 no híbrido). Esse é o número mais exposto a sobreajuste: são só 24 consultas `none`, e o piso por bm25 que parecia igual no conjunto inteiro caiu para 0,750 na validação em 2 partes. O piso escolhido (cobertura) ficou estável nas duas metades (0,958), o que conta a favor, mas com 24 casos cada consulta vale 4 pontos percentuais.
3. **O MRR (0,748) é o mais frágil dos três.** Ele já caiu de 0,765 para 0,745 com uma mudança de conteúdo (links de navegação no README virando resumo, nota do S3), sem mudança de código.
4. **O teste honesto ainda não foi feito:** consultas novas, escritas sem olhar o catálogo nem os pisos. O SC-008 (uso real por duas semanas) é esse teste. Até lá, o 0,86 vale como "passa com folga num golden favorável", não como a qualidade esperada para outro usuário.

### Sync real (conta do autor, só leituras, credencial do `gh`)

| Comando | Modo | Duração interna | Processo inteiro | Chamadas | Pontos | Repositórios gravados | Esperas |
|---|---|---:|---:|---:|---:|---:|---|
| `omt sync --json` (1ª, havia um push novo) | incremental | 7,2 s | – | 2 | 2 | 1 | nenhuma |
| `omt sync --json` (sem mudanças) | none (L0) | 0,63 s | 1,9 s | 1 | 1 | 0 | nenhuma |
| `omt sync --json` (sem mudanças, repetição) | none (L0) | 0,71 s | 1,9 s | 1 | 1 | 0 | nenhuma |
| `omt sync --full --json` | full (L1) | 31,7 s | 33,0 s | 6 | 6 | 193 | nenhuma |
| `omt sync --json` em data dir vazio (sync inicial T1 + T2) | full | 77,6 s | 78,8 s | 73 | 33 | 193 (479 capacidades) | nenhuma |

Todas terminaram completas (`complete: true`, sem pendências). A reconciliação completa custou 6 pontos contra o orçamento de 300. O sync inicial rodou num diretório de dados temporário, com uma cópia do `config.toml`, e o catálogo real não foi tocado.

### Bench de escala (`npm run bench`, dados sintéticos)

Todas as 8 metas passaram: sync sem mudanças 0,1 s e 1 ponto; sync inicial 153,5 s (3 execuções retomadas pelo orçamento; 1.243 chamadas HTTP, 643 pontos); 0 chamadas fora do GitHub falso; `find` p95 10,1 / 36,9 / 48,0 ms (lexical / híbrido determinístico / híbrido com modelo real); 5.000 capacidades. Os números batem com o `docs/spikes/bench-F1.md` de 2026-12-10 (153,7 s; 13,8 / 36,2 / 48,7 ms).

Por padrão o script reescreve `docs/spikes/bench-F1.md`. Como este ticket só pode alterar o MASTER e este arquivo, rodei com `--report` apontando para uma pasta temporária, e o `bench-F1.md` ficou como estava.

## CI (SC-006 e FR-029)

Run [48690916627](https://github.com/VIDORETTO/oh-my-tools/actions/runs/48690916627), PR #1, commit `bbe6efc`, iniciado em 2026-12-11T01:32Z, evento `pull_request`. Resultado geral: **failure**.

| Job | `npm ci` | `npm run check` | Testes |
|---|---|---|---|
| ubuntu-latest, Node 24.x | ok | **ok** | 329/329 |
| ubuntu-latest, Node 26.x | ok | **ok** | 329/329 |
| windows-latest, Node 26.x | ok | **ok** | 329/329 |
| windows-latest, Node 24.x | ok | **falhou** | 327/329 |

**A falha:** em `packages/core/test/sync-ratelimit.test.ts`, dois testes estouraram o timeout de 15 s do arquivo (`vi.setConfig({ testTimeout: 15_000 })`, linha 11):

- `AC-028: with a budget of 5 calls the run stops, lists what is left, find works, and the next run resumes from the saved cursor` (linha 102): 15.127 ms;
- `a 502 with an HTML body is not retried at the same size: the same cursor is asked again at 25, and later pages stay at 25` (linha 178): 15.117 ms.

Em seguida o `afterEach` (linha 20) falhou com `EPERM` no `rmSync` do diretório temporário (`omt-rate-*`). É efeito do timeout, porque o banco ainda estava aberto, e não é uma segunda causa.

**Leitura:** é margem de tempo no Windows, não erro de lógica. Os mesmos dois testes levam ~1,4 s no Linux e ~14,1 s no windows-latest com Node 26.x, onde passaram por menos de 1 s de folga. Na run verde anterior (48454804651, commit `3bb421c`) eles levavam 25 a 35 s no Windows e 10 a 13 s no Linux, com timeout de 120 s. O `bbe6efc` tirou o espaçamento de 1 s do cliente (FD-020), e os testes ficaram mais rápidos, mas o timeout caiu junto para 15 s, abaixo do que o Windows precisa com folga. Localmente (Windows, Node 25) `npm run check` passou com 329/329. A causa da lentidão de ~10× no Windows não foi investigada aqui. Correção: ticket corretivo (dar folga ao timeout ou achar o que custa ~13 s no Windows). Não corrigi, porque está fora do escopo do ticket.

**Efeito nos critérios:** o SC-006 pede instalação limpa, e ela passou nos dois sistemas. O FR-029 pede uma CI que rode os testes em Windows e Linux, e hoje essa CI está vermelha em 1 de 4 jobs. Além disso, a CI roda os testes de `omt eval` (`packages/core/test/eval.test.ts`, `packages/cli/test/eval.test.ts`) dentro do `npm run check`, mas não tem um passo próprio `omt eval` com o golden de teste. Leio isso como cumprimento parcial do FR-029.

## Ressalvas de consistência (não bloqueiam)

- **ADR-004 × S1:** o ADR-004 cita a conta com 39 próprios e 149 estrelas e tempos de 0,7–1,0 s no L0; o `S1-github-sync.md` atual foi gerado de novo em 2026-12-11 e mostra 40/153 e ~0,54 s. Os dois são medições reais de momentos diferentes, e a decisão não muda.
- **Toolkit não configurado:** o `config.toml` do autor tem `toolkits = []`, então o peso de origem `toolkit` (1,4) não entrou no SC-001 (contagem `toolkit: 0` no `omt status`). Os repositórios próprios recebem T2 do mesmo jeito. Depois da renomeação do toolkit (`dev-toolkit` → `oficina`), designá-lo é configuração do autor. O FD-011 trata de manter a designação depois de uma renomeação.

## Findings abertos e impacto

| Finding | Severidade | O que é | Impacto no fechamento |
|---|---|---|---|
| FD-008 | note | Estrela removida e outra adicionada no mesmo intervalo mantêm o `totalCount`; a removida só vira `gone` na reconciliação diária | Item sem estrela pode aparecer no `find` por até 24 h. Não afeta SC |
| FD-011 | note | Toolkit designado por `owner/repo`; renomeado, perde a origem `toolkit` até a configuração ser atualizada | Relevante agora: o toolkit do autor foi renomeado. Não afeta SC (nenhum toolkit configurado) |
| FD-012 | note | Detectores do MASTER §12.2/§12.3 além dos AC (n8n, `is_template`, `ai-catalog.json`, `scripts/`, `.oh-my-tools.yaml`) e limiar de coleção não exercitado | Cobertura de tipos, não de recuperação. Não afeta SC |
| FD-015 | minor | `publicId()` sempre gera `gh:`; uma segunda fonte real geraria ids com prefixo errado | Precisa de decisão de spec antes de uma segunda fonte (F6). Não afeta SC |
| FD-019 | note | Texto anterior à spec rev 2 ainda atribui os rótulos do golden ao autor | Documentação. Não afeta SC |

Nenhum finding aberto é `major` ou `blocker`. Os 19 restantes estão resolvidos.

## Recomendação: **continuar**, com duas condições

O critério da visão diz: continuar para o F2 se Recall@5 ≥ 0,75 via CLI no golden e a sincronização cumprir NFR-03/NFR-04. As duas condições foram medidas e atingidas: Recall@5 0,860 com `omt eval --min-recall5 0.75` saindo com 0; sync sem mudanças em 0,1 s / 1 ponto (bench) e 0,6–0,7 s / 1 ponto (real); sync inicial em 153,5 s com 5.000 capacidades e zero chamadas de LLM. Recall@5 não está na faixa de "repensar" (0,60 a 0,75) nem na de "parar" (abaixo de 0,60), e continuaria fora delas mesmo sem o modelo de embeddings (0,772 no modo lexical).

As condições:

1. **CI verde antes de promover o CAND-002.** O job windows-latest/Node 24.x falha por timeout em dois testes de `sync-ratelimit.test.ts`. É um ticket corretivo pequeno, mas o F2 multiplica a superfície de testes, e o problema de tempo no Windows deve ser entendido antes disso.
2. **O SC-008 continua sendo o gate de parada que falta.** A visão manda parar ou reposicionar se o autor não usar o `omt find` no dia a dia durante duas semanas. Esse sinal não existe ainda, e ele é também o único teste da qualidade de busca fora de um golden calibrado (ver "Peso da calibração"). Recomendo que as duas semanas de uso comecem agora, em paralelo ao planejamento do F2, e que a decisão de implementar o F2 olhe esse resultado.

A decisão de produto do autor de 2026-12-10 ajuda: sugestões só quando o usuário pede, com a proatividade (hooks e gating, H-004/H-005) como opção ligada pela pessoa, e não como padrão. Com isso, o caminho principal do F2 depende menos das hipóteses mais arriscadas do MVP (R-01, R-02) e mais do que este effort já mostrou, que é busca boa sob pedido explícito. Em compensação, a H-006 (silêncio ≥ 0,90) fica menos crítica no caminho padrão. No modo lexical ela segue abaixo (0,750), o que importa para quem recusar o download do modelo.

## Comandos executados

Na raiz do repositório, em 2026-12-10 (UTC−3):

| Comando | Código de saída |
|---|---|
| `npx tsx packages/cli/src/bin.ts eval --golden eval/local/golden.toml --json` | 0 |
| `npx tsx packages/cli/src/bin.ts eval --golden eval/local/golden.toml --min-recall5 0.75 --json` | 0 |
| `OMT_DATA_DIR=<cópia temporária com [index] vectors = false> npx tsx packages/cli/src/bin.ts eval --golden eval/local/golden.toml --json` | 0 |
| `npx tsx packages/cli/src/bin.ts status --json` | 0 |
| `npx tsx packages/cli/src/bin.ts sync --json` (3 vezes) | 0, 0, 0 |
| `npx tsx packages/cli/src/bin.ts sync --full --json` | 0 |
| `OMT_DATA_DIR=<pasta temporária só com o config.toml> npx tsx packages/cli/src/bin.ts sync --json` | 0 |
| `npx tsx packages/cli/src/bin.ts eval --golden eval/local/golden.toml --json` (de novo, depois do `--full`) | 0 |
| `npm run bench -- --report <pasta temporária>/bench-F1-tk018.md` | 0 |
| `npm run check` | 0 (329/329) |
| `gh run list --branch feat/catalog-m1-m3`; `gh run watch 48690916627 --exit-status`; `gh run view 48690916627 --log-failed` / `--log` | 0; **1** (run com falha); 0 |

O `config.toml` real do autor não foi alterado (mesmo hash MD5 antes e depois), e o catálogo real só foi alterado pelos próprios `omt sync`.
