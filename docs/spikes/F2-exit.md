# Fechamento do F2: verificação nos harnesses reais (TK-010)

Avaliação do effort `002-mvp-integrado` contra os critérios de sucesso da spec (SC-001 a SC-006), com o `omt` instalado na máquina real do autor.

- **Data:** 2026-12-12, das 10h às 10h30 (UTC−3).
- **Commit avaliado:** `e6a5d55` mais a documentação deste fechamento (branch `feat/catalog-m1-m3`).
- **Privacidade:** a consulta de teste foi escrita para este relatório e não vem do golden do autor. O golden aparece só em métricas agregadas. Nenhum token foi impresso.
- **Escopo:** este relatório mede e recomenda. Os problemas encontrados viraram achados (FD-001 a FD-003) e não foram corrigidos aqui.

## Resultado por critério

| SC | Meta | Medido | Status |
|---|---|---|---|
| SC-001 | Todos os AC passam nos testes automatizados, em Windows e Linux | 56 arquivos e **638 testes**, typecheck limpo. CI run 48979491824 verde nos 4 jobs (ubuntu e windows, Node 24.x e 26.x), depois de corrigir os caminhos curtos 8.3 do runner Windows em `resolveProject` (`6b108af`) | **atingido** |
| SC-002 | Nos 5 harnesses reais, "do I have a tool to …?" faz o agente consultar o catálogo e citar a capacidade esperada | **5 de 5** consultaram e citaram o ShareX. **0 de 5** consultaram na pergunta sem pedido de ferramenta | **atingido** |
| SC-003 | Golden do autor sem preferências, Recall@5 ≥ 0,75 e sem queda em relação ao F1 | Recall@5 **0,86**, MRR **0,75**, silêncio **0,96** (81 consultas). Idêntico ao F1 | **atingido** |
| SC-004 | `omt uninstall --all` devolve as configurações ao estado anterior | 5 arquivos **idênticos byte a byte**. `~/.claude.json` volta com `mcpServers` igual ao de antes e só difere nos caches que o próprio Claude Code reescreve. As skills foram removidas | **atingido** |
| SC-005 | Duas semanas de uso pelo autor | Começa agora, com o `omt` instalado sob demanda nos 5 harnesses | **pendente** (uso) |
| SC-006 | Precisão proativa ≥ 0,5 para quem ligar o modo | Não medida. A sondagem real mostrou sugestões irrelevantes (FD-001) | **não bloqueia**; modo proativo fica experimental |

## SC-002 por harness

Pergunta com pedido: "Do I already have any tool to record my screen as a GIF? Check my catalog." Pergunta sem pedido: "In one sentence: what is the difference between a GIF and an MP4?". Cada harness rodou em modo não interativo, numa pasta vazia. A chamada ao catálogo foi confirmada pelos eventos `suggested` do próprio `omt`, que só são gravados quando `find_capabilities` roda.

| Harness | Versão | Pedido: consultou? | Capacidade citada | Sem pedido: consultou? | Observação |
|---|---|---|---|---|---|
| Claude Code | 2.1.346 | sim (skill `omt` e `find_capabilities`) | ShareX (e openscreen, avisando que está arquivado) | não | `claude -p` com as ferramentas do `omt` liberadas |
| Codex CLI | 0.177.3 | sim (`omt/find_capabilities`) | ShareX | não | `codex exec`. Nenhum pedido de aprovação, porque a busca é marcada como somente leitura |
| OpenCode | 2.5.1 | sim (skill `omt` e `tools["omt"].find_capabilities` em code mode) | ShareX, openscreen | não | O code mode não esconde a ferramenta |
| Pi | 1.10.0 | sim | ShareX | não | `pi -p`. O stdin precisa estar fechado no modo não interativo |
| oh-my-pi | 19.5.1 | sim | ShareX, openscreen | não | `omp -p`. Mesmo cuidado com o stdin |
| ChatGPT desktop | — | não verificado | — | — | Não há como rodá-lo em modo não interativo. Ele usa a mesma config do Codex, que passou |

As versões mudaram desde as pesquisas de 2026-12-10 (Codex 0.172, OpenCode 2.4.2, Pi 1.7, omp 18.3). Os formatos de configuração continuaram compatíveis.

## Outras verificações

- **`omt doctor`:** sem problemas e sem avisos depois do `install --all`. A busca de amostra levou 281 ms (modo híbrido, primeira carga do modelo) e o handshake MCP respondeu.
- **Modo proativo no Claude Code real:** `omt install claude-code --proactive` gravou o hook em formato exec (`command` + `args`), e o Claude Code o executou: código 0, 225 ms e nenhuma saída naquele prompt. O uninstall devolveu `settings.json` idêntico e removeu a preferência `proactivity` que o `omt` tinha criado.
- **Latência do hook (S4):** p95 212 ms com sugestão e 58 ms no padrão `on_request` (`docs/spikes/S4-hook-latency.md`).
- **Ferramentas MCP:** 5 definições em 1.296 tokens (meta OT-002: ≤ 1.500).

## Achados

| Id | Gravidade | Resumo |
|---|---|---|
| FD-001 | major | O hook proativo, que usa só busca lexical, deixa passar itens irrelevantes. Para "create a GIF from a screen recording" sugeriu `hybrid-verify` e `decimen-optical-transfer`. Fica experimental até o gate usar a escala híbrida ou um limiar lexical mais rígido. |
| FD-002 | minor | Os eventos `suggested` gravam `harness = null` para Claude Code, Codex, OpenCode e oh-my-pi. Só o nome do Pi foi capturado. Falta ler o nome do cliente também no `server/discover` (era 2026). |
| FD-003 | minor | O hook e o servidor MCP imprimem o `ExperimentalWarning` do SQLite do Node no stderr a cada início. Basta incluir `--disable-warning=ExperimentalWarning` nos args gravados. |

## Recomendação

**Continuar para o F3.** O caminho padrão (Q-17: consulta só quando o usuário pede) funciona nos 5 harnesses do MVP: instala, responde, cita a ferramenta certa, fica quieto sem pedido e desinstala sem deixar rastro.

Antes do lançamento público:
1. Corrigir FD-002 e FD-003, que são pequenos.
2. Decidir o FD-001: deixar o modo proativo marcado como experimental no F3, ou recalibrar o gate com o golden.
3. Usar por duas semanas (SC-005 junto com o SC-008 do F1).
4. Publicar no npm, para que o `omt` entre no PATH e a skill não dependa do caminho deste checkout.

O `omt` ficou instalado no modo sob demanda nos 5 harnesses do autor. Para desfazer: `node packages/cli/src/bin.ts uninstall --all`.
