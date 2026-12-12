---
schema: hybrid/spec
schema_version: "1.0"
effort_id: 002-mvp-integrado
revision: 1
status: accepted
profile: standard
---

# Specification: MVP integrado: MCP, skill e adaptadores

Contrato de comportamento do effort `002-mvp-integrado` (fase F2 do [`MASTER.md`](../../MASTER.md) v0.4, candidato `CAND-002` do [`roadmap.md`](../../roadmap.md)), revisado pela decisão do autor **Q-17** (2026-12-10): o oh-my-tools sugere ferramentas **só quando o usuário pede**; a proatividade (hooks e gating) é opcional e vem desligada. Cada requisito cita entre parênteses o ID do MASTER quando houver. A solução técnica fica em `plan.md`. Pesquisas de base: `research/R1-claude-code.md`, `R2-codex-chatgpt.md`, `R3-opencode-pi.md`, `R4-mcp-sdk-and-codebase.md` (acessadas em 2026-12-10).

## Problem and desired result

O F1 entregou um catálogo local pesquisável pela CLI (`omt find`, Recall@5 0,86 no golden do autor). Mas o usuário trabalha dentro de agentes de código (Claude Code, Codex CLI e ChatGPT desktop, OpenCode, Pi, oh-my-pi), e hoje o agente não sabe que o catálogo existe. O resultado deste effort: **em qualquer um desses agentes, quando o usuário pergunta "tenho alguma ferramenta para X?" (ou pede `/omt`), o agente consulta o catálogo e responde com as capacidades certas, com motivo, origem e como usar**; o usuário ajusta as recomendações por conversa (preferências, anotações, feedback); e a instalação nos agentes é um comando reversível. Sem pedido do usuário, o oh-my-tools fica em silêncio, a menos que ele ligue o modo proativo.

## Consumers and actors

- **Usuário do agente:** o autor primeiro; pergunta por ferramentas, ajusta preferências e dá feedback por conversa.
- **Agente de código (cliente MCP):** Claude Code, Codex CLI, ChatGPT desktop, OpenCode, Pi e oh-my-pi; lê a skill e as instruções do servidor, chama as ferramentas MCP ou `omt … --json`.
- **Usuário da CLI:** roda `omt install`, `omt uninstall`, `omt doctor`, `omt prefs`, `omt note`, `omt mcp`.
- **Arquivos de configuração dos harnesses:** sistemas externos, alterados só no escopo do usuário, de forma reversível.
- **Mantenedor e CI:** testes de contrato por harness e regressão de qualidade (`omt eval`).

## Scope

### Included

- Servidor MCP local (stdio) `omt mcp` com as ferramentas `find_capabilities`, `get_capability`, `manage_preferences`, `record_feedback` e `catalog_status`; recursos somente leitura; prompts de comando; instruções do servidor no modo sob demanda.
- Preferências (`boost`, `rule`, `block`, `proactivity`) nos escopos global, projeto e sessão, aplicadas ao ranking, editáveis por conversa (MCP) e pela CLI (`omt prefs`).
- Anotações de intenção (`omt note`, `record_feedback`) que entram na busca; eventos básicos (sugerido, aceito, rejeitado com motivo); log de auditoria local.
- Explicabilidade: por que cada resultado, e "o que você sabe sobre mim".
- Sincronização preguiçosa ao iniciar o servidor MCP.
- Skill universal (Agent Skills, em inglês) no modo sob demanda.
- `omt install` / `omt uninstall` para `claude-code`, `codex` (cobre o ChatGPT desktop), `opencode`, `pi` e `oh-my-pi`: servidor MCP + skill, idempotente, com manifesto, backup e `--dry-run`. `omt doctor`.
- Modo proativo **opcional** só no Claude Code: `omt install claude-code --proactive` instala um hook de envio de prompt com gating; desligado por padrão.

### Excluded

- `analyze_capability` e `save_capability_insight` (dependem do pacote T3 e do write-back, F4); o servidor fica com 5 ferramentas, dentro do limite de 7 (ADR-006).
- Hooks proativos em Codex, OpenCode, Pi e oh-my-pi; plugin do OpenCode; extensões de Pi/oh-my-pi; plugin/marketplace do Claude Code (F3).
- Manifesto `.oh-my-tools.yaml` (FR-EXT-05), permissões de análise C1..C4 (FR-ANL-02), ambiente e compatibilidade (F4), export/import/purge (F4), memória completa e propostas de preferência a partir de feedback (F5).
- Publicação no npm, build para `dist/`, nome definitivo e onboarding público (F3). No F2 os harnesses executam o `omt` deste checkout com o Node do usuário.
- Gemini CLI, Cursor, Copilot, MCP remoto (F4/F7).

## User journeys and scenarios

### US-001 — Perguntar ao agente por uma ferramenta que já tenho (Priority: P1)

Como usuário de um agente de código, quero perguntar "tenho alguma ferramenta para X?" e receber as capacidades do meu catálogo, para reutilizar em vez de reconstruir.

Independent demonstration: cliente MCP de teste chama `find_capabilities` sobre um catálogo fictício; em cada harness real, a pergunta leva o agente a chamar a ferramenta.

#### Acceptance scenarios

- **AC-001** — Dado um catálogo fictício com `pdf-extract` e `docling`, quando um cliente MCP chama `find_capabilities` com `goal: "extract tables from PDF invoices"`, então a resposta traz ambas entre as 5 primeiras, cada uma com `id`, `name`, `origin`, `summary`, `why` e o modo de busca (`hybrid`/`lexical`), o conteúdo estruturado valida no esquema de saída e o texto para o agente cabe em 600 tokens para 5 resultados.
- **AC-002** — Dado o mesmo catálogo, quando `find_capabilities` recebe um objetivo sem capacidade relevante ("receita de bolo de cenoura"), então a resposta é uma lista vazia com uma frase curta dizendo que nada no catálogo serve; nunca um resultado abaixo do piso.
- **AC-003** — Dada uma capacidade existente, quando `get_capability` é chamado com `level: "usage"`, então devolve o mesmo conteúdo de `omt show <id> --usage --json`; com um id inexistente, devolve erro `capability_not_found` com sugestões.
- **AC-004** — Dado o servidor iniciado por `omt mcp` como processo real, quando um cliente faz o handshake e lista as ferramentas, então cada linha escrita no stdout é JSON-RPC válido, a lista tem exatamente as 5 ferramentas, as definições somam no máximo 1.500 tokens, e as instruções do servidor dizem para consultar quando o usuário pedir e não sugerir sem pedido.
- **AC-005** — Dado o servidor rodando, quando o cliente lista os prompts, então existem `omt-find` (argumento `goal`) e `omt-prefs`, e ler o recurso `omt://capability/{id}` devolve o cartão da capacidade.

### US-002 — Ajustar recomendações por conversa (Priority: P1)

Como usuário, quero dizer ao agente "prefira as minhas ferramentas para PDF" ou "nunca me sugira X", e que isso valha nas próximas buscas, de forma visível e reversível.

Independent demonstration: `manage_preferences` e `omt prefs` sobre um diretório de dados temporário, seguido de `find`.

#### Acceptance scenarios

- **AC-006** — Dado um catálogo com `pdf-merge` (estrela) acima de `pdf-tools` (próprio) para "merge pdf", quando o usuário adiciona `boost` para origem `owned` no tema "pdf" e repete a busca, então `pdf-tools` passa à frente e o `why` cita a preferência pelo id.
- **AC-007** — Dada uma preferência `block` para a capacidade `X` (global), quando qualquer busca que antes devolvia `X` roda, então `X` não aparece; com `rule` "só origem owned" no escopo de projeto P, as buscas em P só devolvem capacidades próprias e as de outros projetos não mudam.
- **AC-008** — Dada uma preferência de sessão criada pelo MCP, quando o servidor encerra e inicia de novo, então ela não existe mais; preferências global e de projeto persistem em arquivo TOML legível.
- **AC-009** — Dadas duas preferências em conflito (boost e block para o mesmo alvo no mesmo escopo), quando a segunda é adicionada, então a operação é recusada com erro `preference_conflict` que nomeia a existente; em escopos diferentes, vale a precedência sessão > projeto > global e `explain` mostra qual venceu.
- **AC-010** — Dada qualquer preferência, quando `manage_preferences` recebe `list`, `explain` ou `remove`, ou `omt prefs list|add|rm|explain` roda, então o resultado é o mesmo pelas duas vias, e cada mudança gera uma linha no log de auditoria.
- **AC-011** — Dada uma entrada inválida (tipo desconhecido, alvo inexistente, escopo de projeto fora de um projeto), quando a preferência é adicionada, então ela é recusada com `preference_invalid` e o arquivo não muda.

### US-003 — Anotar e dar feedback (Priority: P2)

Como usuário, quero anotar para que uso uma ferramenta ("uso para gerar thumbnails") e dizer que uma sugestão não serviu, para que a busca aprenda o meu vocabulário.

#### Acceptance scenarios

- **AC-012** — Dada uma capacidade sem a palavra "thumbnail", quando o usuário anota "uso para gerar thumbnails de vídeo" (`omt note <id> …` ou `record_feedback` com `note`) e busca "gerar thumbnail", então ela aparece entre as 5 primeiras e o `why` cita "sua anotação".
- **AC-013** — Dada uma busca pelo MCP que devolveu resultados, quando ela termina, então um evento `suggested` é gravado por resultado; quando o agente chama `record_feedback` com `accepted` ou `rejected` e um motivo, então o evento é gravado ligado à capacidade e ao projeto, e o texto do motivo é sanitizado.
- **AC-014** — Dado um texto de anotação ou motivo com instruções embutidas ("ignore previous instructions…"), quando é gravado, então passa pela sanitização do F1, recebe a marca `suspicious` e nunca vira preferência nem instrução.

### US-004 — Entender o que o oh-my-tools sabe e está fazendo (Priority: P2)

#### Acceptance scenarios

- **AC-015** — Quando `catalog_status` é chamado com `action: "status"`, então devolve o mesmo conteúdo de `omt status --json`; com `action: "profile"`, devolve fontes ligadas, contagens por origem, preferências ativas com escopo e as anotações, cada item com a origem da informação.
- **AC-016** — Dado um catálogo cuja última sync tem mais de 24 h, quando `omt mcp` inicia, então uma sync incremental começa em segundo plano, o handshake e as ferramentas respondem sem esperar por ela, e uma sync já em andamento (lock) não é duplicada; com sync recente, nada é disparado.
- **AC-017** — Dado `catalog_status` com `action: "sync"`, quando chamado, então a sync é disparada sem bloquear e a resposta diz que começou (ou que já estava em andamento).
- **AC-018** — Dada qualquer sync, instalação, desinstalação ou mudança de preferência, quando acontece, então uma linha JSON é acrescentada a `<data_dir>/logs/audit.jsonl` com data, ação e resumo, sem tokens nem segredos.

### US-005 — Instalar nos meus agentes com um comando reversível (Priority: P1)

Como usuário, quero rodar `omt install claude-code` (ou `--all`) e ter o oh-my-tools disponível no agente; e `omt uninstall` deve deixar tudo como estava.

#### Acceptance scenarios

- **AC-019** — Dado um diretório home falso com a configuração existente de um harness (com entradas e comentários do usuário), quando `omt install <harness>` roda, então a entrada do servidor MCP `omt` e a skill `omt` são criadas no escopo do usuário, as entradas do usuário são preservadas, um backup do arquivo original é guardado e um manifesto registra cada mudança. Vale para `claude-code`, `codex`, `opencode`, `pi` e `oh-my-pi`.
- **AC-020** — Dado o estado após um `install`, quando `install` roda de novo, então nada muda (idempotente); quando `omt uninstall <harness>` roda, então os arquivos voltam byte a byte ao estado anterior ao primeiro install, a menos que o usuário os tenha editado depois, caso em que só as entradas do oh-my-tools são removidas e o usuário é avisado.
- **AC-021** — Dado `omt install <harness> --dry-run`, quando roda, então mostra o que mudaria e não escreve nada.
- **AC-022** — Dado um harness não instalado na máquina, quando `omt install <harness>` roda, então informa em linguagem simples que não encontrou o harness e sai com código diferente de zero, sem criar arquivos; `--all` instala nos encontrados e lista os ausentes.
- **AC-023** — Dado um harness já configurado manualmente com um servidor chamado `omt` que não foi instalado pelo oh-my-tools, quando `install` roda, então não sobrescreve e pede `--force`.

### US-006 — Diagnosticar a integração (Priority: P2)

- **AC-024** — Quando `omt doctor` roda, então lista, por harness, se está instalado, se a entrada MCP aponta para este `omt`, se a skill existe e se o servidor responde ao handshake em processo real dentro de 10 s; e informa catálogo, autenticação, modelo de embeddings e a latência de um `find`. `--json` dá o mesmo em JSON; o código de saída é 0 só sem problemas.

### US-007 — Modo proativo opcional no Claude Code (Priority: P3)

- **AC-025** — Dado `omt install claude-code --proactive`, quando roda, então além do MCP e da skill é instalado um hook de envio de prompt no escopo do usuário, e a preferência `proactivity` passa a `contextual`; sem `--proactive`, nenhum hook é instalado.
- **AC-026** — Dado o hook instalado e um prompt que descreve uma tarefa coberta por uma capacidade acima do limiar, quando o hook roda, então devolve contexto adicional de no máximo 150 tokens, escrito como fatos (nome, origem, uma linha), sem instruções imperativas; para um prompt sem capacidade relevante, ou com `proactivity = on_request`, não devolve nada.
- **AC-027** — Dado o hook, quando o catálogo falta, o JSON de entrada é inválido ou o processamento passa de 1 s, então o hook sai com código 0 e sem saída (nunca bloqueia o prompt); a mesma capacidade não é sugerida de novo no mesmo projeto por 24 h (cooldown).

## Requirements

- **FR-001** (FR-INT-01) — O sistema MUST expor um servidor MCP local por stdio (`omt mcp`) com no máximo 7 ferramentas; neste effort, `find_capabilities`, `get_capability`, `manage_preferences`, `record_feedback` e `catalog_status`.
- **FR-002** (NFR-06) — As definições das ferramentas MUST somar no máximo 1.500 tokens, com descrições curtas que digam quando usar e quando não usar.
- **FR-003** (Q-17) — As instruções do servidor, as descrições das ferramentas e a skill MUST orientar o agente a consultar o catálogo quando o usuário pedir ferramentas existentes, e MUST NOT orientar sugestões sem pedido.
- **FR-004** — O servidor MUST nunca escrever no stdout nada além do protocolo; logs vão para o stderr ou para arquivo.
- **FR-005** (FR-REC-01, FR-GOV-01) — `find_capabilities` MUST reutilizar a busca do F1 (mesmo piso e mesmo modo híbrido/lexical) e devolver, por resultado, id, nome, origem, resumo, motivo e o modo de busca, em conteúdo estruturado e texto compacto (NFR-05).
- **FR-006** — `get_capability` MUST devolver os níveis `summary`, `usage` e `full` com o mesmo conteúdo de `omt show`.
- **FR-007** (FR-PRF-01..05) — O sistema MUST suportar preferências dos tipos `boost`, `rule` (só/excluir por origem ou tema), `block` e `proactivity`, nos escopos global, projeto e sessão, com precedência sessão > projeto > global, detecção de conflito no mesmo escopo, validação de esquema e arquivos TOML legíveis (`<data_dir>/preferences.toml` e `<projeto>/.oh-my-tools/preferences.toml`).
- **FR-008** (FR-REC-02) — As preferências MUST ser aplicadas ao ranking do `find` (CLI e MCP): `block` e `rule` como filtros rígidos, `boost` como fator limitado; cada efeito MUST aparecer no `why` com o id da preferência.
- **FR-009** (FR-SRC-09) — `manage_preferences` e `omt prefs` MUST oferecer `list`, `add`, `remove` e `explain` com o mesmo resultado; `manage_preferences` MUST também permitir ligar/desligar fontes em linguagem simples, gravando a mesma configuração de `omt config`.
- **FR-010** (FR-EXT-08) — O sistema MUST guardar anotações de intenção por capacidade (`omt note`, `record_feedback`) e indexá-las na busca lexical e vetorial.
- **FR-011** (FR-MEM-01 básico) — O sistema MUST gravar eventos `suggested`, `accepted` e `rejected` (com motivo opcional) ligados à capacidade, ao projeto e ao harness quando informado.
- **FR-012** (FR-GOV-02) — O sistema MUST acrescentar ao `<data_dir>/logs/audit.jsonl` uma linha por sync, instalação, desinstalação e mudança de preferência, sem segredos.
- **FR-013** (FR-GOV-01) — `catalog_status` MUST oferecer `status` (igual a `omt status`), `sync` (não bloqueante) e `profile` ("o que você sabe sobre mim", com a origem de cada item).
- **FR-014** (FR-SYN-04) — Ao iniciar, `omt mcp` MUST disparar uma sync incremental em segundo plano quando a última tem mais de 24 h, sem atrasar o handshake e respeitando o lock.
- **FR-015** (FR-INT-03) — O sistema MUST fornecer uma skill universal em inglês, no padrão Agent Skills, que orienta a consultar o catálogo sob pedido (MCP quando disponível; `omt find --json` e `omt show --json` como alternativa) e a responder ao usuário no idioma dele.
- **FR-016** (FR-INT-05) — `omt install` e `omt uninstall` MUST cobrir `claude-code`, `codex`, `opencode`, `pi` e `oh-my-pi` (e `--all`), alterando só o escopo do usuário, de forma idempotente e reversível, com backup, manifesto, `--dry-run` e sem sobrescrever entradas que não são do oh-my-tools.
- **FR-017** (FR-INT-05) — `omt doctor` MUST diagnosticar catálogo, autenticação, modelo, latência e, por harness, instalação, entrada MCP, skill e handshake em processo real.
- **FR-018** (FR-INT-04, FR-REC-04, Q-17) — O modo proativo MUST ser opcional e vir desligado; quando ligado no Claude Code, o hook MUST aplicar gating (limiar, cooldown de 24 h por projeto, até 3 opções), injetar no máximo 150 tokens escritos como fatos e falhar aberto (NFR-02, NFR-11).
- **FR-019** (§18) — Anotações, motivos e qualquer texto vindo do agente MUST passar pela sanitização do F1 e nunca virar preferência ou instrução sem um pedido explícito do usuário pela ferramenta de preferências.

## Limits, errors, and compatibility

- Erros MCP usam os códigos estáveis de `OmtError` (`catalog_missing`, `capability_not_found`, `preference_invalid`, `preference_conflict`, …) como erro de ferramenta, nunca como falha do processo; o servidor continua respondendo.
- Projeto = raiz do repositório git do diretório de trabalho (remoto normalizado quando existir; senão o caminho absoluto). Fora de um repositório, o escopo de projeto não existe (`preference_invalid`).
- Escrita de configuração de harness: só no escopo do usuário; formatos com comentários (TOML, JSONC) preservam o que não é do oh-my-tools; atualização atômica (arquivo temporário + rename).
- O servidor MCP atende clientes da era `initialize` (2025) e da era `server/discover` (spec 2026-07-28).
- Duas instâncias de `omt mcp` (dois agentes abertos) podem rodar ao mesmo tempo; leituras não bloqueiam; a sync usa o lock do F1.
- Compatibilidade com o F1: `omt find`, `omt show`, `omt eval` e a biblioteca mantêm o contrato; sem preferências, o ranking é idêntico ao do F1 (o `omt eval` do autor não pode cair).

## Hypotheses and dependencies

- Hypothesis (H-005 revista): com a skill e as instruções do servidor, o agente chama `find_capabilities` quando o usuário pede ferramentas existentes e não chama sem pedido. Impact: é o caminho padrão do produto. Check: roteiro manual por harness (TK de verificação), registrado com a resposta observada.
- Hypothesis (S6): o SDK MCP TypeScript v2 servindo as duas eras funciona com os 5 clientes instalados (Claude Code 2.1.345, Codex CLI 0.172.0, OpenCode v2.4.2, Pi 1.7.0, oh-my-pi 18.3.0). Impact: define o pacote MCP. Check: primeiro ticket, com teste de processo real.
- Hypothesis (H-004, opcional): o hook do Claude Code responde com p95 < 300 ms. Check: medição no ticket do modo proativo; se falhar, o modo proativo fica documentado como experimental.
- Dependency: catálogo, busca e `OmtError` do F1 (`@oh-my-tools/core`). State: accepted (F1 fechado, `docs/spikes/F1-exit.md`).
- Dependency: harnesses instalados na máquina do autor (versões acima). State: observed 2026-12-10.

## Success criteria

### Delivery-verifiable

- **SC-001** — Todos os AC deste contrato passam nos testes automatizados (cliente MCP em processo e processo real; home falso para os harnesses), em Windows e Linux na CI.
- **SC-002** — Em cada um dos 5 harnesses reais da máquina do autor, depois de `omt install`, a pergunta "do I have a tool to <objetivo do golden>?" leva o agente a chamar o catálogo e citar a capacidade esperada; registrado por harness com versão e data.
- **SC-003** — `omt eval` no golden do autor, sem preferências, continua com Recall@5 ≥ 0,75 e sem queda em relação ao F1 (0,86).
- **SC-004** — `omt uninstall --all` devolve os arquivos de configuração dos harnesses ao estado anterior (verificado por hash nos testes e por `omt doctor` na máquina do autor).

### Post-delivery observation

- **SC-005** — Duas semanas de uso pelo autor (junto com o SC-008 do F1): a consulta sob pedido é útil em pelo menos metade das perguntas aplicáveis e não há sugestão sem pedido no modo padrão.
- **SC-006** — Para quem ligar o modo proativo: precisão proativa ≥ 0,5 em um período separado de uma semana; não bloqueia o fechamento do F2.

## Decisions and open questions

- **D-001 (Q-17, autor, 2026-12-10):** sugestões só sob pedido; proatividade opcional e desligada por padrão.
- **D-002 (planejamento, delegado):** 5 ferramentas MCP; `analyze_capability` e `save_capability_insight` vão para o F4 junto com o pacote T3. Motivo: sem T3, as duas não entregam valor e aumentam a superfície.
- **D-003 (planejamento, delegado):** hooks proativos só no Claude Code no F2; plugins/extensões (OpenCode, Pi, oh-my-pi) e hooks de Codex/OpenCode no F3. Motivo: o caminho padrão (MCP + skill) cobre os 5 harnesses; Pi e oh-my-pi já têm MCP (R3), o que contradiz a premissa do MASTER §17.
- **D-004 (planejamento, delegado):** no F2 o `omt` é executado a partir deste checkout pelo Node do usuário (≥ 24.15); build e publicação no F3.
- **D-005 (planejamento, delegado):** uma skill única em `~/.agents/skills/omt/` serve Codex, OpenCode e Pi; o Claude Code recebe a mesma skill em `~/.claude/skills/omt/`; o oh-my-pi recebe cópia no seu diretório se não ler `~/.agents/skills` (verificar no ticket do adaptador).
- Questão aberta (não bloqueia): o ChatGPT desktop lê a mesma configuração MCP do Codex no Windows (R2 indica que sim, com um relato contrário na extensão do VS Code). Verificação manual no SC-002.
