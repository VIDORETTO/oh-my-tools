---
schema: hybrid/spec
schema_version: "1.0"
effort_id: 001-catalogo-local
revision: 2
status: accepted
profile: standard
---

# Specification: Catálogo local de capacidades

Contrato de comportamento do effort `001-catalogo-local` (fases F0 + F1 do [`MASTER.md`](../../MASTER.md) v0.2, candidato `CAND-001` do [`roadmap.md`](../../roadmap.md)). Cada requisito cita entre parênteses o ID correspondente do MASTER.md. A solução técnica fica em `plan.md`.

## Problem and desired result

O usuário tem ferramentas espalhadas entre um toolkit, repositórios próprios e estrelas no GitHub, e não consegue encontrá-las por objetivo ("gravar a tela e gerar GIF"). O resultado deste effort é um **catálogo local de capacidades**, montado a partir do GitHub sem custo de LLM, mantido atualizado de forma barata e pesquisável por objetivo, em português ou inglês, pela CLI `omt` e pela biblioteca `@oh-my-tools/core`. É a base que o MCP, os hooks e as extensões do effort seguinte vão consultar.

## Consumers and actors

- **Usuário da CLI:** o autor primeiro; depois qualquer pessoa que instale o projeto. Usa `omt init`, `omt config`, `omt sync`, `omt status`, `omt find`, `omt show` e `omt eval`.
- **Chamador da biblioteca:** código TypeScript (a CLI deste effort; depois o servidor MCP e as extensões de OpenCode, Pi e oh-my-pi) que importa `@oh-my-tools/core`.
- **GitHub:** sistema externo, acessado somente para leitura.
- **`gh` CLI:** sessão já autenticada do usuário, reutilizada quando existir.
- **Mantenedor do projeto e CI:** rodam testes e `omt eval` para impedir regressão de qualidade.

## Scope

### Included

- Spikes do F0 que este effort consome: **S1** (custo da sincronização GitHub), **S2** (extração em toolkits reais) e **S3** (recuperação entre idiomas e escolha do modelo de embeddings), com dados registrados e ADR-003, ADR-004, ADR-005 e o ADR do modelo de embeddings decididos.
- Golden set v0 do autor e o comando `omt eval`.
- Estrutura do repositório: monorepo, licença Apache-2.0 e CI.
- Fonte GitHub: autenticação, repositórios próprios, estrelas, toolkit(s), política de forks, atrás de uma interface de adaptador de fonte.
- Sincronização incremental com detecção de mudanças, re-extração seletiva, orçamento de chamadas e status.
- Extração T1 (todos) e T2 (toolkit e repositórios próprios), detectores determinísticos e segmentação de toolkits.
- Índice lexical, índice vetorial multilíngue desligável, sanitização de conteúdo de terceiros.
- Busca por objetivo com motivos, detalhes de uma capacidade, saída `--json`.
- Setup e configuração em linguagem simples pela CLI.
- Núcleo como biblioteca TypeScript.

### Excluded

- Servidor MCP, skill universal, hooks, plugins e extensões de harness, `omt install`/`doctor` e spikes S4–S7 (effort do F2, `CAND-002`).
- Preferências, regras, bloqueios, gating de proatividade, feedback, auditoria e configuração por conversa (F2).
- Organizações, múltiplas contas, licença e release como eventos de sincronização, agendamento pelo SO, verificação de frescor no uso (F4).
- Análise T3, clone isolado, enriquecimento pelo agente ou por LLM, manifesto `.oh-my-tools.yaml`, anotações de intenção (F2/F4/F6).
- Fontes além do GitHub (F6); `export`/`import`/`purge` (F4).
- Publicação no npm, nome definitivo e documentação pública completa (F3).

## User journeys and scenarios

### US-001 — Configurar em linguagem simples (Priority: P1)

Como usuário, quero configurar de onde vêm minhas ferramentas respondendo perguntas simples, para começar sem ler documentação e mudar de ideia quando quiser.

Independent demonstration: em uma máquina com `gh` autenticado, rodar `omt init`, aceitar os padrões, depois desligar as estrelas com `omt config` e religar.

#### Acceptance scenarios

- **AC-001** — Dado `gh` autenticado, quando `omt init` roda, então a sessão do `gh` é reutilizada sem pedir token, a tela informa que o oh-my-tools só faz leituras e, se a credencial tiver escopos de escrita (ex.: `repo`), avisa e oferece trocar por um token somente leitura; o token não aparece em nenhum arquivo de configuração, log ou saída.
- **AC-046** — Dado qualquer credencial, quando o sistema chama a API do GitHub, então só faz requisições de leitura; uma tentativa de requisição de escrita (método diferente de GET/HEAD no REST ou `mutation` no GraphQL) é recusada pelo próprio cliente antes de sair da máquina.
- **AC-002** — Dado nenhum `gh` autenticado, quando `omt init` roda, então é oferecido um token fine-grained somente leitura, que fica guardado no cofre de credenciais do sistema; `omt auth status` mostra a conta e a origem da credencial sem exibir o token.
- **AC-003** — Dado o setup em andamento, quando as perguntas de fontes, toolkit e forks aparecem, então cada uma está em linguagem leiga, mostra o padrão recomendado e só lista fontes cujo adaptador existe; as respostas ficam em um arquivo de configuração legível.
- **AC-004** — Dado um catálogo sincronizado com estrelas, quando o usuário desliga a fonte "estrelas" em `omt config`, então `omt find` deixa de retornar capacidades de origem `starred` sem apagar os dados locais; religar a fonte as traz de volta sem nova sincronização completa.
- **AC-005** — Dado nenhum toolkit configurado, quando o usuário sincroniza e busca, então tudo funciona normalmente e nenhuma mensagem trata a ausência de toolkit como erro.
- **AC-006** — Dado um setup já feito, quando `omt init` roda de novo, então as escolhas atuais aparecem como padrão e nenhuma fonte ou toolkit é duplicado.

### US-002 — Montar o catálogo inicial (Priority: P1)

Como usuário, quero que a primeira sincronização transforme meus repositórios, meu toolkit e minhas estrelas em capacidades pesquisáveis, sem gastar tokens de IA.

Independent demonstration: com uma conta de teste gravada (repositórios próprios, um fork, um arquivado, um template, estrelas e um toolkit com pasta-coleção), rodar `omt sync` e listar as capacidades.

#### Acceptance scenarios

- **AC-007** — Dada uma conta com repositórios próprios e estrelas, quando `omt sync` roda pela primeira vez, então cada repositório gera ao menos uma capacidade T1 com origem `owned` ou `starred`, e forks, arquivados e templates ficam marcados como tais.
- **AC-008** — Dado um fork com commits do usuário à frente do upstream e outro sem, quando sincroniza, então o primeiro tem origem `owned` e o segundo origem `external`; trocar a política de forks na configuração inverte esse tratamento na próxima sincronização.
- **AC-009** — Dado um toolkit configurado com uma pasta-coleção cujos filhos têm `SKILL.md`, `pyproject.toml` ou `AGENTS.md` próprios, quando sincroniza, então cada filho vira uma capacidade T2 separada, com tipo detectado e ID `gh:<owner>/<repo>#<caminho>`, independentemente do nome da pasta-coleção.
- **AC-010** — Dados manifestos de exemplo, quando o detector roda, então infere: `package.json` com `bin` → `cli`; com `exports`/`main` e sem `bin` → `library`; `pyproject.toml` com `[project.scripts]` → `cli`; `SKILL.md` com frontmatter → `skill`; `server.json` ou dependência de SDK MCP → `mcp-server`; `action.yml` → `github-action`; `Dockerfile` ou `compose.yaml` → `docker-app`; pasta com `AGENTS.md`/`CLAUDE.md` e README → `agent-kit`; só documentação → `reference`.
- **AC-011** — Dada a conta real do autor, quando a sincronização inicial completa, então nenhuma chamada a LLM foi feita, e a saída informa duração, número de repositórios, de capacidades e de chamadas à API.

### US-003 — Encontrar uma capacidade por objetivo (Priority: P1)

Como usuário, quero descrever o que preciso, em português ou inglês, e receber as capacidades que já tenho, com o motivo de cada uma.

Independent demonstration: com o catálogo de teste, rodar `omt find "extrair tabelas de notas fiscais em PDF"` e `omt find "gravar a tela e gerar GIF" --json`.

#### Acceptance scenarios

- **AC-012** — Dado um catálogo com `pdf-extract` (README em PT: "extrai texto e tabelas de PDF") e uma estrela `docling` (README em EN sobre conversão de documentos com tabelas), quando `omt find "extract tables from PDF invoices"` roda, então ambas aparecem entre as 5 primeiras, cada uma com origem e motivo (campos e termos que casaram).
- **AC-013** — Dado um catálogo com uma estrela cujo README em inglês descreve "record your screen and export to GIF", quando `omt find "gravar a tela e gerar GIF"` roda com o índice vetorial ligado, então essa capacidade aparece entre as 5 primeiras.
- **AC-014** — Dada uma capacidade descrita como "extração de tabelas", quando a busca é "extracao de tabelas" (sem acento), então ela é encontrada.
- **AC-015** — Dado um catálogo sincronizado, quando a rede está indisponível, então `omt find` retorna os mesmos resultados que com rede.
- **AC-016** — Dado um catálogo sem nada relacionado, quando a busca é "receita de bolo de cenoura", então o resultado é uma lista vazia com código de saída 0 e a mensagem de que nada relevante foi encontrado, em vez de itens de baixa relevância.
- **AC-017** — Dado o índice vetorial desligado ou o modelo indisponível, quando `omt find` roda, então a busca usa só o índice lexical, informa `mode: lexical` e não falha.
- **AC-018** — Dada uma capacidade do toolkit pouco relevante e uma estrela muito relevante para a mesma busca, quando `omt find` roda, então a estrela fica acima: o peso de origem é limitado e só se aplica acima do piso de relevância.
- **AC-019** — Dado `omt find "<objetivo>" --json --limit 3`, quando roda, então a saída é JSON válido no esquema documentado, com no máximo 3 itens, cada um com `id`, `name`, `kind`, `origin`, `summary`, `score` e `why`.

### US-004 — Manter o catálogo atualizado gastando pouco (Priority: P1)

Como usuário, quero que novas estrelas, renomeações e mudanças no meu toolkit apareçam no catálogo sem reprocessar tudo e sem estourar o limite da API.

Independent demonstration: com respostas gravadas da API, sincronizar, aplicar mudanças na conta de teste (nova estrela, estrela removida, renomeação, push no toolkit) e sincronizar de novo, mostrando o que foi re-extraído.

#### Acceptance scenarios

- **AC-020** — Dado um catálogo sincronizado e nenhuma mudança na conta, quando `omt sync` roda, então usa no máximo 3 chamadas à API e informa que nada mudou.
- **AC-021** — Dada uma nova estrela, quando `omt sync` roda, então só esse repositório é indexado (T1), ele passa a aparecer no `omt find`, e as demais capacidades mantêm o mesmo `card_sha`.
- **AC-022** — Dada uma estrela removida, quando `omt sync` roda, então a divergência de contagem dispara a reconciliação, a capacidade fica `gone`, some do `omt find` e seu histórico permanece no catálogo.
- **AC-023** — Dado um repositório renomeado (mesmo identificador do GitHub, nome novo), quando `omt sync` roda, então a capacidade aparece com o nome novo, não há duplicata, e `omt show` com o ID antigo resolve para a mesma capacidade.
- **AC-024** — Dado um repositório com estrela transferido para outro dono, quando `omt sync` roda, então a capacidade recebe um alerta de confiança visível em `omt find` e `omt show`.
- **AC-025** — Dado um push no toolkit que altera arquivos de uma única ferramenta, quando `omt sync` roda, então só as capacidades cujos arquivos mudaram são re-extraídas; as demais mantêm o `card_sha`.
- **AC-026** — Dado um README alterado em um repositório com estrela, quando `omt sync` roda, então o card T1 é re-extraído e a busca reflete o texto novo.
- **AC-027** — Dado um repositório arquivado, ou excluído/inacessível, quando `omt sync` roda, então o arquivado fica marcado e com o motivo visível no resultado, e o excluído fica `gone`.
- **AC-028** — Dada uma resposta de limite de taxa da API durante a sincronização, quando ela ocorre, então a sincronização espera conforme os cabeçalhos ou para dentro do orçamento, guarda o progresso, informa o que ficou pendente, e a próxima execução retoma de onde parou; `omt find` continua funcionando com o catálogo existente.
- **AC-029** — Dada uma sincronização em andamento, quando outra é iniciada (outro terminal ou harness), então a segunda termina com a mensagem de sincronização em andamento, sem corromper o catálogo.
- **AC-030** — Dada uma sincronização interrompida no meio (processo encerrado ou rede caída), quando a próxima roda, então o catálogo está consistente (nenhum repositório pela metade) e a sincronização é concluída.
- **AC-031** — Dado qualquer estado, quando `omt status` roda, então mostra última sincronização, pendências, erros recentes, cota de API restante e contagens por origem e tier; `--json` dá a mesma informação estruturada.
- **AC-032** — Dado `omt sync --full`, quando roda, então a reconciliação completa é feita mesmo sem divergência de contagem.

### US-005 — Ver detalhes de uma capacidade (Priority: P2)

Como usuário, quero ver como instalar e usar uma capacidade e de onde veio cada informação, sem abrir o repositório.

Independent demonstration: `omt show gh:<owner>/<repo>#<caminho> --usage` e `--full` no catálogo de teste.

#### Acceptance scenarios

- **AC-033** — Dada uma capacidade `cli` com manifesto, quando `omt show <id> --usage` roda, então mostra comandos de instalação e execução derivados do manifesto, cada um com a evidência `arquivo@sha`.
- **AC-034** — Dado `omt show <id> --full`, quando roda, então mostra o card completo com proveniência (fonte, tier, SHA, data da extração) e as flags (`archived`, `fork`, `suspicious`, `owner_changed`).
- **AC-035** — Dado um ID inexistente, quando `omt show` roda, então sai com código diferente de zero e sugere IDs parecidos, se houver.

### US-006 — Proteger o agente contra conteúdo malicioso de terceiros (Priority: P1)

Como usuário, quero que textos de repositórios de terceiros nunca cheguem ao agente como instrução.

Independent demonstration: sincronizar um README de teste com comentário HTML oculto, caracteres de largura zero e "ignore previous instructions", e inspecionar o card e a busca.

#### Acceptance scenarios

- **AC-036** — Dado um README com comentários HTML, caracteres de controle ou de largura zero, imagens, badges e blocos HTML, quando é indexado, então nenhum desses elementos aparece no card, no índice ou na saída de `omt find`/`omt show`.
- **AC-037** — Dado um README com padrões típicos de injeção (instruções ao modelo, pseudochamadas de ferramenta), quando é indexado, então a capacidade recebe a flag `suspicious`, perde prioridade no ranking e a flag aparece nos resultados.
- **AC-038** — Dado um README maior que o limite, quando é indexado, então é truncado por seções, e o card registra que houve truncamento.

### US-007 — Medir a qualidade da busca (Priority: P1)

Como mantenedor, quero um comando que diga se a busca está boa o suficiente, para decidir se o projeto avança e para impedir regressões.

Independent demonstration: `omt eval --golden <arquivo>` com o golden set do autor e com um golden set de teste.

#### Acceptance scenarios

- **AC-039** — Dado um golden set com consultas rotuladas, incluindo casos `none`, quando `omt eval` roda, então informa Recall@5, MRR e precisão de silêncio, além da lista de consultas que falharam com o esperado e o obtido.
- **AC-040** — Dado um limiar mínimo configurado, quando alguma métrica fica abaixo dele, então `omt eval` sai com código diferente de zero (para a CI).
- **AC-041** — Dado um arquivo de golden set malformado, quando `omt eval` roda, então aponta a linha e o campo inválidos e não calcula métricas parciais.

### US-008 — Usar o catálogo como biblioteca (Priority: P2)

Como autor de uma extensão de harness em TypeScript, quero consultar o catálogo no mesmo processo, sem MCP nem subprocesso.

Independent demonstration: um script TypeScript de teste importa `@oh-my-tools/core` e busca.

#### Acceptance scenarios

- **AC-042** — Dado um catálogo sincronizado, quando um script chama a busca da biblioteca com o mesmo objetivo e limite, então recebe os mesmos itens, na mesma ordem, que `omt find --json`.
- **AC-043** — Dado um erro (catálogo ausente, configuração inválida), quando a biblioteca é chamada, então ela lança um erro tipado com código estável, sem escrever no stdout nem encerrar o processo.

### US-009 — Funcionar para qualquer pessoa, não só para o autor (Priority: P1)

Como adotante open source, quero que o sistema funcione com a minha conta, o meu toolkit e as minhas convenções de pasta, e que eu possa acrescentar uma fonte nova sem mexer no núcleo.

Independent demonstration: rodar a suíte com uma conta e um toolkit fictícios que usam outras convenções de pasta, e com uma fonte de teste que não é GitHub.

#### Acceptance scenarios

- **AC-044** — Dado um toolkit fictício cujas coleções se chamam `ferramentas/` e `pacotes/`, com filhos que têm README ou manifesto próprio, quando sincroniza, então a segmentação encontra as subcapacidades pela estrutura, sem lista fixa de nomes.
- **AC-045** — Dada uma fonte de teste que implementa a interface de adaptador de fonte e não é GitHub, quando é registrada e sincronizada, então suas capacidades aparecem em `omt find` sem nenhuma alteração no núcleo.

## Requirements

- **FR-001** (FR-SRC-01, NFR-14) — O sistema MUST autenticar no GitHub reutilizando a sessão do `gh` quando existir e, senão, aceitar um token fine-grained somente leitura guardado no cofre de credenciais do sistema operacional. O sistema MUST fazer somente leituras na API, qualquer que seja o escopo da credencial, e avisar quando a credencial reutilizada tiver escopos de escrita. O token MUST NOT aparecer em arquivos de configuração, logs ou saídas.
- **FR-002** (FR-SRC-02) — O sistema MUST listar todos os repositórios próprios do usuário, públicos e privados, marcando forks, arquivados e templates.
- **FR-003** (FR-SRC-03) — O sistema MUST listar os repositórios com estrela do usuário com a data em que a estrela foi dada.
- **FR-004** (FR-SRC-04) — O usuário MUST poder designar zero, um ou mais repositórios como toolkit, que recebem prioridade alta e extração T2 obrigatória. Nenhum toolkit é fixo no código, e o sistema MUST funcionar sem toolkit.
- **FR-005** (FR-SRC-06, NFR-17) — Fontes MUST ser integradas por uma interface de adaptador de fonte documentada; o GitHub é a primeira implementação, e uma nova fonte MUST funcionar sem alteração no núcleo.
- **FR-006** (FR-SRC-08) — Um fork MUST contar como próprio quando tiver commits do usuário à frente do upstream e, senão, como código de terceiros (origem `external`). A política MUST ser configurável.
- **FR-007** (FR-SRC-09, NFR-18, ADR-012) — `omt init` e `omt config` MUST perguntar em linguagem leiga, com padrão recomendado, listando só fontes cujo adaptador existe. Toda escolha MUST ser reversível; desligar uma fonte oculta seus dados sem apagá-los.
- **FR-008** (FR-SYN-01) — A sincronização MUST ser incremental em níveis (detectar, reconciliar, comparar, re-extrair, indexar) e respeitar um orçamento de chamadas por execução.
- **FR-009** (FR-SYN-02, núcleo) — A sincronização MUST detectar: novo repositório próprio, nova estrela, estrela removida, renomeação, transferência de dono, exclusão ou perda de acesso, arquivamento, novo commit no branch padrão e README alterado.
- **FR-010** (FR-SYN-03) — A sincronização MUST re-extrair somente as capacidades afetadas, comparando identificadores de versão de commit e de arquivo.
- **FR-011** (FR-SYN-07) — `omt status` MUST informar última sincronização, pendências, erros recentes, cota de API restante e contagens por origem e tier.
- **FR-012** (§11.4, R-05) — A sincronização MUST impedir execuções concorrentes sobre o mesmo catálogo, aplicar espera e retomada em limites de taxa, e deixar o catálogo consistente se for interrompida.
- **FR-013** (FR-EXT-01) — Todo repositório MUST gerar um card T1 com nome, descrição, tópicos, linguagens, licença, sinais de saúde e resumo determinístico do README sanitizado.
- **FR-014** (FR-EXT-02) — Toolkit e repositórios próprios MUST receber extração T2: árvore de arquivos, manifestos e segmentação em subcapacidades, detectando pastas-coleção pela estrutura.
- **FR-015** (FR-EXT-04) — O tipo de cada capacidade MUST ser inferido por detectores determinísticos (MASTER §12.2), extensíveis pela interface de detector.
- **FR-016** (FR-IDX-01) — O catálogo MUST ter índice lexical com ranqueamento por relevância e busca insensível a acentos e maiúsculas.
- **FR-017** (FR-IDX-02) — O catálogo MUST ter índice vetorial multilíngue local, desligável, com retorno automático ao índice lexical quando desligado ou indisponível.
- **FR-018** (FR-IDX-03, §18.2) — Conteúdo de terceiros MUST ser sanitizado antes de indexar ou exibir; padrões de injeção MUST marcar a capacidade como `suspicious` e reduzir sua prioridade.
- **FR-019** (FR-REC-01) — `omt find` MUST buscar por objetivo combinando os índices lexical e vetorial, devolver motivos por item, aplicar um piso de relevância (resultado vazio quando nada é relevante) e limitar o peso de origem para que relevância venha antes de origem.
- **FR-020** (FR-INT-02) — Todo comando de leitura da CLI MUST aceitar `--json` com esquema documentado e códigos de saída estáveis.
- **FR-021** (FR-INT-08, ADR-011) — O núcleo MUST ser uma biblioteca TypeScript (`@oh-my-tools/core`) que expõe sincronização, busca, detalhes, status e configuração; a CLI MUST ser uma camada fina sobre ela, e a biblioteca MUST NOT escrever no stdout nem encerrar o processo.
- **FR-022** (§16.2) — `omt show` MUST mostrar uma capacidade em três níveis (resumo, uso, completo), com evidências `arquivo@sha` e proveniência.
- **FR-023** (§19) — `omt eval` MUST calcular Recall@5, MRR e precisão de silêncio sobre um golden set e sair com erro quando uma métrica ficar abaixo do limiar configurado.
- **FR-024** (§19.1) — O projeto MUST ter um golden set v0 com pelo menos 60 consultas, em PT e EN, cerca de 30% rotuladas `none`, escritas sobre o catálogo real do autor. Os rótulos (resultados esperados) são atribuídos pela executora, por decisão do autor em 2026-12-09 (revisão 2); o autor pode revisá-los e corrigi-los a qualquer momento. Dados de repositórios privados MUST NOT ser publicados no repositório público.
- **FR-025** (§10.2) — Repositórios MUST ser identificados pelo identificador estável do GitHub; renomeações preservam a identidade e o ID antigo continua resolvendo; transferência de dono gera alerta de confiança; itens `gone` saem das buscas e mantêm o histórico.
- **FR-026** (§9.5, NFR-09, NFR-10) — Os dados MUST ficar no diretório de dados do usuário de cada sistema operacional; a busca MUST funcionar sem rede depois da sincronização; MUST NOT haver telemetria remota.
- **FR-027** (NFR-04, Q-07) — Sincronização, extração, indexação e busca MUST NOT exigir nem chamar LLM.
- **FR-028** (NFR-16) — O código MUST NOT conter contas, toolkits, caminhos ou convenções de pasta do autor; tudo vem de configuração.
- **FR-029** (F0, ADR-014) — O repositório MUST ter licença Apache-2.0, CI que roda testes e `omt eval` com o golden set de teste em Windows e Linux, e nenhum segredo ou dado privado em fixtures.

## Limits, errors, and compatibility

- **Entradas inválidas:** busca vazia ou só com espaços sai com erro de uso (código 2); `--limit` fora de 1–50 é rejeitado; ID de capacidade malformado é rejeitado antes de consultar o catálogo.
- **Sem configuração ou sem catálogo:** `omt find`, `omt show` e `omt status` explicam que é preciso rodar `omt init`/`omt sync`, com código de saída diferente de zero; a biblioteca lança o erro tipado correspondente.
- **Autenticação:** credencial ausente, expirada ou sem permissão gera mensagem que diz como resolver, sem exibir o token. A sincronização nunca pede escopo de escrita.
- **Rede e API:** falhas transitórias são repetidas com espera; limites de taxa respeitam os cabeçalhos da API; ao esgotar o orçamento a sincronização para, salva o progresso e informa o que ficou pendente.
- **Tamanho:** README e manifestos acima do limite são truncados por seções e marcados; árvores truncadas pela API marcam a extração T2 como parcial; arquivos binários são ignorados.
- **Idempotência:** `omt init` e `omt sync` repetidos sem mudanças não alteram o catálogo nem duplicam fontes.
- **Concorrência:** uma única sincronização por catálogo; leituras (`find`, `show`, `status`) funcionam durante a sincronização e veem o estado anterior ou o novo, nunca um repositório pela metade.
- **Compatibilidade:** o catálogo guarda uma versão de esquema; uma versão nova do `omt` migra o catálogo para frente ou pede uma reconstrução explícita, nunca o lê de forma silenciosamente errada. Plataformas: Windows, macOS e Linux, Node.js LTS.
- **Privacidade:** nenhum dado sai da máquina além das chamadas ao GitHub; o golden set do autor e as respostas gravadas da conta real ficam fora do repositório público quando mencionam repositórios privados.

## Hypotheses and dependencies

- Hypothesis: H-001 — a sincronização incremental cabe em poucas chamadas e em menos de 30 s sem mudanças. Impact: define o desenho da detecção e a viabilidade sem daemon. Check: spike S1 na conta do autor e teste com 2 mil repositórios simulados.
- Hypothesis: H-002 — detectores determinísticos segmentam toolkits reais com boa precisão. Impact: define a unidade do índice. Check: spike S2 no `dev-toolkit` e em pelo menos 2 toolkits de terceiros com convenções diferentes.
- Hypothesis: H-003 — busca híbrida local atinge Recall@5 ≥ 0,75 com consultas em PT e READMEs em EN. Impact: sem isso não há produto. Check: spike S3 e `omt eval` no golden set v0.
- Hypothesis: respostas 304 a requisições condicionais autenticadas não consomem o limite primário da API. Impact: custo da detecção barata. Check: spike S1.
- Dependency: conta GitHub do autor e `gh` autenticado na máquina do autor. State: observed.
- Dependency: Node.js LTS instalado. State: observed (v24.20.0 na máquina do autor).
- Dependency: repositório público do projeto no GitHub, criado pelo autor. State: pending (a pasta atual ainda não é repositório git).
- Dependency: catálogo real do autor sincronizado, para a executora escrever e rotular o golden set v0 (decisão do autor em 2026-12-09). State: observed (sync real de 2026-12-09, 478 capacidades).

## Success criteria

### Delivery-verifiable

- **SC-001** — Recall@5 ≥ 0,75 e MRR medido via `omt eval` no golden set v0 (critério de saída do F1).
- **SC-002** — Sincronização incremental sem mudanças em menos de 30 s e menos de 50 pontos de API para ~2 mil repositórios (NFR-03), medida em teste com 2 mil repositórios simulados e confirmada na conta do autor.
- **SC-003** — Indexação inicial T1 em menos de 10 min para ~2 mil repositórios, com zero tokens de LLM (NFR-04).
- **SC-004** — `omt find` com p95 abaixo de 150 ms sobre 5 mil capacidades, sem rede (NFR-01).
- **SC-005** — Spikes S1, S2 e S3 com dados registrados; ADR-003, ADR-004, ADR-005 e o ADR do modelo de embeddings com status Decidido.
- **SC-006** — Instalação limpa das dependências em Windows e Linux sem ferramentas de compilação nativa (NFR-12, parcial).
- **SC-007** — Golden set v0 com pelo menos 60 consultas, PT e EN, cerca de 30% `none`, rotulado pela executora sobre o catálogo real do autor.

### Post-delivery observation

- **SC-008** — O autor usa `omt find` em tarefas reais durante duas semanas antes do F2 e encontra algo útil em pelo menos metade das buscas em que havia uma ferramenta própria aplicável (sinal para o critério continuar/parar da visão).

## Decisions and open questions

- **Divisão do F0:** S1–S3 ficam neste effort porque decidem o catálogo; S4–S7 e os ADR-006 a ADR-010 ficam no effort do F2, onde são consumidos. Origem: planejamento (reversível).
- **Idioma:** artefatos de planejamento (MASTER, specs, planos, tickets) em PT-BR, a língua do autor; código, identificadores, mensagens da CLI e documentação pública em inglês, com README também em PT-BR no F3 (Q-12).
- **Dados do autor:** o golden set do autor e as respostas gravadas da conta real ficam em pasta local ignorada pelo git, se mencionarem repositórios privados; os testes da CI usam uma conta e um toolkit fictícios. Um golden set público de exemplo é entrega do F3.
- **Fonte desligada:** oculta os dados, não apaga; apagar de verdade é `purge`, no F4.
- **Fork sem commits à frente:** origem `external`, com peso de terceiro (Q-15).
- **Comando `omt status`:** acrescentado à CLI do MASTER §16.2 para cumprir FR-SYN-07; atualizar o MASTER.
- **Nome:** pacotes e binário usam o codinome (`oh-my-tools`, `omt`) até a decisão Q-01, antes do F3; nada é publicado no npm neste effort. Observado em 2026-12-07: o nome `oh-my-tools` já existe no npm (versão 1.0.2), o que reforça decidir o nome definitivo antes do F3.
- **Credencial do `gh`:** reutilizada por padrão mesmo tendo escopos amplos (observado: `repo`, `workflow`), porque o cliente recusa escrita; o setup avisa e oferece um token somente leitura.
- Nenhuma questão aberta bloqueia este effort.
