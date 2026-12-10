# TODO gerado

<!-- GENERATED: hybrid tickets are the canonical source. Edit the ticket, then render again. -->

## [ ] TK-001 — TK-001 — Esqueleto do monorepo e catálogo vazio
Status: `in_progress` | Bloqueado por: nenhum

Execução recomendada — Luna/Haiku · medium · direct — Esqueleto com padrões conhecidos (npm workspaces, TS, vitest) e um aceite observável simples; as decisões de stack já estão no plano.

- [ ] executar a sequência canônica do ticket

## [ ] TK-003 — TK-003 — Credenciais e cliente GitHub somente leitura
Status: `in_progress` | Bloqueado por: TK-001

Execução recomendada — Terra/Sonnet · medium · direct — Toca segurança (vazamento de token, escrita na API) e integra subprocesso do gh, keyring nativo e ganchos do Octokit; precisa de diagnóstico cuidadoso.

- [ ] executar a sequência canônica do ticket

## [ ] TK-002 — TK-002 — Spike S1: custo real da sincronização GitHub
Status: `in_progress` | Bloqueado por: TK-001, TK-003

Execução recomendada — Terra/Sonnet · medium · direct — Integração com a API real do GitHub e medição de custo por pontos exigem diagnóstico de formatos e limites ainda não observados.

- [ ] executar a sequência canônica do ticket

## [ ] TK-004 — TK-004 — GitHub falso e sincronização inicial T1
Status: `in_progress` | Bloqueado por: TK-002, TK-003

Execução recomendada — Sol/Opus · medium · direct — Fixa contratos que todo o resto usa (SourceAdapter, esquema do catálogo, GitHub falso) com restrições entre módulos; erro aqui custa retrabalho em vários tickets.

- [ ] executar a sequência canônica do ticket

## [ ] TK-005 — TK-005 — Sanitização de conteúdo de terceiros
Status: `in_progress` | Bloqueado por: TK-004

Execução recomendada — Luna/Haiku · medium · direct — Função pura com entradas e saídas literais em fixtures; o contrato de sanitização está fechado na spec e no MASTER §18.2.

- [ ] executar a sequência canônica do ticket

## [ ] TK-007 — TK-007 — Formato do golden set e golden set v0
Status: `implemented` | Bloqueado por: TK-004

Execução recomendada — Luna/Haiku · medium · direct — Parser com esquema simples e um rascunho gerado do catálogo; o julgamento de relevância é do autor, não da executora.

- [ ] executar a sequência canônica do ticket

## [ ] TK-008 — TK-008 — Sincronização incremental e `omt status`
Status: `in_progress` | Bloqueado por: TK-004

Execução recomendada — Terra/Sonnet · medium · direct — Muitos eventos com aceites literais e o GitHub falso pronto; a dificuldade é a combinação de casos (contagem divergente, renomeação, transferência), não o desenho.

- [ ] executar a sequência canônica do ticket

## [ ] TK-006 — TK-006 — Busca lexical e `omt find` com motivos
Status: `in_progress` | Bloqueado por: TK-001, TK-004, TK-005

Execução recomendada — Terra/Sonnet · medium · direct — Montar a consulta FTS5 a partir de texto livre, pesos bm25, piso de relevância e peso de origem limitado interagem entre si e precisam de calibração com casos de borda.

- [ ] executar a sequência canônica do ticket

## [ ] TK-009 — TK-009 — Extração T2, toolkit e re-extração seletiva
Status: `in_progress` | Bloqueado por: TK-008

Execução recomendada — Terra/Sonnet · medium · direct — Detectores e segmentação têm tabela de verdade explícita, mas a re-extração seletiva por blob SHA cruza sync, árvore e store.

- [ ] executar a sequência canônica do ticket

## [ ] TK-010 — TK-010 — Lock, limite de taxa, interrupção e orçamento
Status: `in_progress` | Bloqueado por: TK-008

Execução recomendada — Sol/Opus · medium · direct — Concorrência entre processos, WAL, transações e retomada após morte do processo exigem raciocínio cuidadoso e testes com processos reais.

- [ ] executar a sequência canônica do ticket

## [ ] TK-015 — TK-015 — `omt eval` e golden set de exemplo
Status: `ready` | Bloqueado por: TK-006, TK-007

Execução recomendada — Luna/Haiku · medium · direct — Métricas padrão (Recall@5, MRR, precisão de silêncio) com valores calculáveis à mão sobre um golden set fictício pequeno.

- [ ] executar a sequência canônica do ticket

## [ ] TK-011 — TK-011 — `omt show` em três níveis com evidência
Status: `in_progress` | Bloqueado por: TK-009

Execução recomendada — Luna/Haiku · medium · direct — Leitura e formatação de cards já extraídos, com saídas literais; o único cálculo novo são comandos de uso derivados de manifestos conhecidos.

- [ ] executar a sequência canônica do ticket

## [ ] TK-012 — TK-012 — Spike S2: segmentação em toolkits reais
Status: `in_progress` | Bloqueado por: TK-009

Execução recomendada — Terra/Sonnet · medium · new_session — Avaliação independente das heurísticas contra toolkits reais; contexto novo evita confirmar o próprio desenho do TK-009.

- [ ] executar a sequência canônica do ticket

## [ ] TK-013 — TK-013 — Setup e configuração em linguagem simples
Status: `in_progress` | Bloqueado por: TK-003, TK-006, TK-009

Execução recomendada — Terra/Sonnet · medium · direct — Fluxo interativo com Prompter testável, reversibilidade de fontes e reaproveitamento das credenciais; a qualidade do texto em linguagem leiga pede atenção.

- [ ] executar a sequência canônica do ticket

## [ ] TK-014 — TK-014 — Interface de adaptador de fonte e generalidade
Status: `ready` | Bloqueado por: TK-009

Execução recomendada — Luna/Haiku · medium · direct — A Interface SourceAdapter já existe; o ticket a exercita com um adaptador de teste e um teste de auditoria, com resultados observáveis diretos.

- [ ] executar a sequência canônica do ticket

## [ ] TK-016 — TK-016 — Spike S3, índice vetorial multilíngue e busca híbrida
Status: `ready` | Bloqueado por: TK-007, TK-013, TK-015

Execução recomendada — Sol/Opus · high · new_session — Decisão com várias alternativas credíveis (estático, ONNX, só lexical) e retrabalho caro; precisa comparar medições e reconciliar latência, tamanho e Recall antes de implementar.

- [ ] executar a sequência canônica do ticket

## [ ] TK-017 — TK-017 — Paridade biblioteca × CLI, erros tipados e bench de escala
Status: `ready` | Bloqueado por: TK-010, TK-016

Execução recomendada — Terra/Sonnet · medium · direct — Paridade e erros são testes diretos; o bench exige gerar 2 mil repositórios sintéticos e medir com cuidado para decidir o ADR-003.

- [ ] executar a sequência canônica do ticket

## [ ] TK-018 — TK-018 — Fechamento do F1: critério de saída
Status: `ready` | Bloqueado por: TK-011, TK-012, TK-013, TK-014, TK-017

Execução recomendada — Sol/Opus · medium · new_session — Avaliação independente do critério de saída do F1 e da decisão continuar/parar; contexto novo evita viés de quem implementou.

- [ ] executar a sequência canônica do ticket
