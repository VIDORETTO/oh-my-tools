# R2. Codex CLI e ChatGPT desktop: integracao do oh-my-tools (F2)

Acesso a todas as fontes: **2026-12-10**. Nota: as URLs `developers.openai.com/codex/*` agora respondem **308** para `learn.chatgpt.com/docs/...` (a documentacao foi movida; ChatGPT e Codex aparecem como superficies da mesma doc). Usar as URLs novas nas referencias.

Fontes (S = fonte):
- S1 https://learn.chatgpt.com/docs/extend/mcp?surface=cli (ex `developers.openai.com/codex/mcp`)
- S2 https://learn.chatgpt.com/docs/build-skills (ex `.../codex/skills`)
- S3 https://learn.chatgpt.com/docs/hooks (ex `.../codex/hooks`)
- S4 https://learn.chatgpt.com/docs/config-file/config-reference (ex `.../codex/config-reference`; lido ate 100k de 166k caracteres)
- S5 https://learn.chatgpt.com/docs/agent-configuration/agents-md (ex `.../codex/guides/agents-md`)
- S6 https://github.com/openai/codex/issues/6465 (issue aberta: extensao VS Code nao enxerga MCP do config.toml)
- S7 https://community.openai.com/t/codex-desktop-app-hangs-on-startup-when-config-toml-contains-invalid-toml-escape-in-mcp-windows-path/1389631 (so o titulo foi visto em busca; conteudo nao lido)
- S8 resultado de busca web (agregado, fonte secundaria): MCP em Windows sem env basico, npx cold start.

## 1. MCP stdio

Fatos (S1, S4):
- CLI: `codex mcp add <nome> --env K=V -- <comando stdio>`; ex. `codex mcp add context7 -- npx -y @upstash/context7-mcp`. `codex mcp list` lista.
- Arquivo: `~/.codex/config.toml` (usuario; Windows = `%USERPROFILE%\.codex\config.toml`, inferido do default de hooks em S3; `$CODEX_HOME` sobrescreve). Escopo de projeto: `.codex/config.toml`, **so em projetos confiaveis**.
- Tabela `[mcp_servers.<nome>]` stdio: `command` (obrig.), `args`, `env` (tabela `[mcp_servers.<nome>.env]`), `env_vars` (lista de nomes do host a repassar), `cwd`.
- Compartilhados: `startup_timeout_sec` (default **10**; `startup_timeout_ms` equivale), `tool_timeout_sec` (default **60**), `enabled`, `required`, `enabled_tools`, `disabled_tools` (aplicado depois), `supports_parallel_tool_calls` (default false).
- Aprovacao: `default_tools_approval_mode` = `auto | prompt | writes | approve` (`writes` pergunta para tool nao marcada read-only); override por tool em `[mcp_servers.<nome>.tools.<tool>] approval_mode`. Os exemplos da doc estao em bloco HTTP, mas as chaves sao descritas como gerais (confirmar por teste em stdio).
- **ChatGPT desktop**: Settings > MCP servers > Add > STDIO > comando > salvar > reiniciar. A doc afirma que **app desktop, CLI e extensao IDE compartilham a mesma configuracao MCP**; ChatGPT **web** nao le config local (S1). Isso confirma a premissa do MASTER para MCP.
- Ressalva: S6 (aberta) relata que a **extensao VS Code** nao carregava servidores do config.toml enquanto o CLI sim. Nao verificado para o app desktop; precisa teste manual.
- Dica: marcar `find/get/status` como read-only (annotations MCP `readOnlyHint: true`) para que `writes` os aprove sem prompt. Nao confirmado em doc como o Codex le `readOnlyHint`; "not marked read-only" sugere que le.

## 2. Agent Skills e AGENTS.md

Fatos (S2): 
- **O MASTER esta desatualizado:** `~/.codex/skills` **nao aparece** na doc. Escopos: REPO `.agents/skills` (de cwd ate a raiz do repo), **USER `$HOME/.agents/skills`**, ADMIN `/etc/codex/skills`, SYSTEM embutido. Symlinks de pastas sao seguidos. Nomes duplicados nao sao mesclados.
- Formato: pasta com `SKILL.md`; frontmatter obrigatorio `name` e `description`; pastas opcionais `scripts/ references/ assets/ agents/` (`agents/openai.yaml`).
- Descoberta: explicita (`$` ou `/skills` no CLI; `@` no ChatGPT) e implicita pela `description`. Divulgacao progressiva: so nome+descricao (+caminho) entram no contexto; orcamento inicial 2% da janela ou 8.000 chars; descricoes sao encurtadas se houver muitas (`skills.max_context_tokens` ate 10.000). Mudancas sao detectadas; reiniciar se nao aparecer.
- `agents/openai.yaml`: `policy.allow_implicit_invocation: false` (default true) desliga invocacao implicita; tambem metadados de UI do app ChatGPT e dependencias de MCP.
- Desabilitar por skill: `[[skills.config]] path = ".../SKILL.md" enabled = false` (ou `name`), ultima entrada vence.
- Windows: sem nota especifica; `$HOME` = `%USERPROFILE%` (inferencia).
- AGENTS.md (S5): global `~/.codex/AGENTS.override.md` ou `AGENTS.md`; depois do root do projeto ate o cwd, um arquivo por diretorio (`override` > `AGENTS.md` > `project_doc_fallback_filenames`); concatenados raiz->cwd; limite `project_doc_max_bytes` default 32 KiB. Papel para nos: canal opcional de instrucao textual; **nao** editar o AGENTS.md do usuario por padrao (so sob `--with-instructions`, com bloco marcado).

## 3. Hooks e equivalentes (S3, S4)

- Existem hoje, **ativos por padrao** (`[features] hooks = false` desliga; `codex_hooks` e alias deprecado). Eventos: PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, **UserPromptSubmit**, SubagentStop, Stop, PreModelRequest, PostModelRequest, Interrupt, **SessionStart**, SubagentStart, SessionEnd.
- Locais: usuario `$CODEX_HOME/hooks.json` (default `~/.codex/hooks.json`); sistema Windows `%ProgramData%\OpenAI\Codex\hooks.json`; projeto confiavel `.codex/hooks.json`; ou tabela `[hooks]` inline no config.toml. Ter os dois no mesmo nivel gera aviso (carrega ambos).
- Entrada: JSON no stdin (`session_id, transcript_path, cwd, hook_event_name, model`, as vezes `turn_id`, `permission_mode`). Saida: stdout puro vira developer context em SessionStart/UserPromptSubmit/SubagentStart; JSON com `additionalContext` tambem; limite ~2.500 tokens (`additionalContextLimit` por handler). Exit 2 + stderr bloqueia (PreToolUse, UserPromptSubmit...). `decision: "block"` via JSON.
- Windows: `commandWindows`/`command_windows` sobrescreve o comando. Timeout default 600 s (SessionEnd/Interrupt 1 s). `async: true` em background.
- **Confianca:** hooks nao gerenciados precisam ser **revisados e confiados** (hash); hook novo ou alterado fica ignorado ate `/hooks` > trust. Isso quebra "instalar e funcionar": `omt install --hooks` deve avisar o usuario do passo de confianca, e o `doctor` deve detectar hook nao confiado se possivel (formato do estado de confianca nao documentado nas paginas lidas: **desconhecido**).
- `notify` (S4): array de strings com comando chamado com payload JSON (eventos de notificacao; doc de campos nao lida). Nao serve para injecao de contexto.
- Prompt/agent handlers sao parseados mas ignorados; so `command` e MCP tool hooks rodam.
- Nao verificado: se hooks valem no app ChatGPT desktop (a doc de hooks lida nao distingue superficie). Tratar como desconhecido; app desktop = Tier B.

## 4. Edicao idempotente do TOML

Fatos: o Codex gerencia o proprio config.toml (`codex mcp add` escreve nele) e usuarios mantem comentarios. Nao encontrei doc oficial sobre biblioteca TOML.
Opcoes (analise nossa, nao fonte primaria):
1. **Delegar ao `codex mcp add/remove`** quando o binario existir: zero risco de formato, mas nao cobre `startup_timeout_sec`/`tools.*.approval_mode`/`enabled_tools` (add so aceita `--env` e comando; seguido de edicao), nem o app desktop sem CLI. Util como caminho primario do `omt install codex` + pos-edicao.
2. **Edicao textual com marcadores** (recomendada para chaves extras): bloco delimitado
   `# >>> oh-my-tools (managed) >>>` ... `# <<< oh-my-tools <<<` contendo apenas `[mcp_servers.omt]` (+ `.env`, `.tools.*`). Preserva 100% do resto; idempotente (substitui o bloco); uninstall remove o bloco. Antes de escrever: parsear o arquivo inteiro com um parser TOML (ex. `smol-toml`, sem preservar comentarios, so validacao) para (a) detectar `[mcp_servers.omt]` ja existente fora do bloco (usuario criou a mao, ou via `codex mcp add`) e nao duplicar (chave duplicada e erro de TOML), (b) validar o resultado antes de gravar.
3. Parse+stringify (smol-toml/@iarna) **descarta comentarios**: nao usar para escrita. Existe `@decimalturn/toml-patch`/`toml-edit`-like em npm que preservam comentarios, mas maturidade nao verificada; evitar dependencia (MASTER 18.1: poucas deps).
Regras: backup `config.toml.omt-bak` na primeira alteracao; escrita atomica (tmp + rename); manifesto de instalacao com hash do bloco; paths Windows em **string literal TOML com aspas simples** (`'C:\\...'` sem escape) ou barras normais; fim de linha preservado (CRLF no Windows). Hooks: preferir `hooks.json` proprio de usuario (JSON, merge estruturado por entradas com `omt hook` no comando) a `[hooks]` inline, e nunca criar os dois no mesmo nivel (aviso S3).

## 5. Quirks Windows ao lancar CLI Node como MCP

Fontes: S6 (issue), S8 (busca), S7 (titulo). Qualidade: relatos de usuarios, nao oficial.
- Startup default 10 s: cold start de `npx -y` (download) estoura. **Nao usar npx** no registro; apontar para instalacao local.
- `npx`/`npm` em Windows sao `.cmd`; spawn sem shell pode falhar; relatos usam `cmd /c` + `npx.cmd` com caminho completo.
- Relatos de servidores MCP sem env basico no Windows (faltam `APPDATA`, `LOCALAPPDATA`, `HOME`, `SystemRoot`, `PATH`...): workaround e bloco `env` explicito. Como o `omt` precisa de `%APPDATA%`/home para achar o indice e credenciais, o instalador deve gravar `env` com os minimos (`SystemRoot`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`) ou o `omt mcp` deve derivar os paths sem depender deles; o `doctor` deve testar o spawn nas mesmas condicoes.
- Path Windows com `\` em string TOML com aspas duplas = escape invalido; ja causou travamento do app desktop na inicializacao (S7, titulo). Instalador deve **validar o TOML apos escrever** e usar literais.
- Recomendacao de launcher: `command = "node"`, `args = ["C:/.../omt/dist/cli.js", "mcp"]` (caminho absoluto do node.exe via `process.execPath` quando o PATH do app for incerto, pois apps GUI podem herdar PATH diferente do terminal; hipotese a testar). Alternativa: shim `omt.cmd` global via `cmd /c`.
- `startup_timeout_sec = 30`, `tool_timeout_sec = 60` (indice local rapido). `node:sqlite`/SQLite nativo: se houver binding nativo, ele precisa existir para a versao do node usada; fixar o node.exe no config evita mismatch.
- stdout do `omt mcp` deve ter so JSON-RPC; logs em stderr. (Ha relato de bug de stdio em S8 titulo "MCP servers all time out, narrowed down to stdio bug", nao lido.)

## 6. Descricoes de tools para uso sob demanda

Nao encontrei guia oficial especifico do Codex sobre redacao de descricoes MCP (S1/S4 nao tratam). Praticas (analise nossa, coerente com Q-17 e NFR-06):
- Descricao da tool `find_capabilities` comeca pelo gatilho do usuario: "Use when the user asks whether they already have a tool, repo, library, script or starred GitHub project for a task (e.g. 'do I have something for X?', 'tenho alguma ferramenta pra...'). Searches the user's personal catalog. Do NOT call unprompted before implementing; call only when the user asks." Sem "antes de implementar algo nao trivial" (isso e proatividade, contra Q-17; o Apendice B atual precisa ser ajustado).
- Frontmatter da skill: `description` curta, gatilhos explicitos e, em ingles, a frase PT equivalente; front-load, pois o Codex trunca descricoes quando ha muitas skills (S2). Considerar `allow_implicit_invocation: true` (default) porque on-demand depende de invocacao implicita; proatividade zero vem do texto, nao da flag.
- Nome curto e distinto do server (`omt`) para o tool ser exposto como `mcp__omt__find_capabilities` (nome exato do prefixo: nao verificado).
- Lembrar: instrucoes do servidor MCP (`instructions`) podem nao ser exibidas pelo Codex (nao verificado); nao depender delas.

## Recomendacao para oh-my-tools

1. **Adaptador unico `codex`** (CLI + app desktop): escreve bloco gerenciado em `~/.codex/config.toml` (ou `$CODEX_HOME`), `[mcp_servers.omt]` com `command="node"`, `args=[<dist/cli.js>, "mcp"]`, `startup_timeout_sec=30`, `tool_timeout_sec=60`, `env` minimo Windows. Preferir `codex mcp add` quando `codex` estiver no PATH e depois completar timeouts por edicao do bloco; senao edicao direta. Validar TOML apos escrever.
2. **Skill em `~/.agents/skills/omt-catalog/SKILL.md`** (USER scope oficial). Corrigir o MASTER (17: `~/.codex/skills` -> `~/.agents/skills`). Esse caminho tambem e lido por outros harnesses do padrao; evita duplicar. Nao criar `~/.codex/skills`.
3. **Hooks off por padrao** (Q-17). Opcao `omt install codex --hooks` escreve `~/.codex/hooks.json` (SessionStart/UserPromptSubmit) e imprime instrucao de confianca (`/hooks`). No MVP F2, sugiro adiar hooks do Codex e entregar so MCP+skill (Tier B); a existencia de hooks e documentada, entao reavaliar em F5.
4. **Aprovacao:** `default_tools_approval_mode = "writes"` para `omt`, com tools de leitura anotadas `readOnlyHint`; `analyze/save/manage_preferences` pedem aprovacao.
5. **AGENTS.md**: nao tocar por padrao; flag opcional com bloco marcado.
6. `omt doctor` para Codex: checar existencia/parse do config.toml, bloco presente, node/dist existem, spawn+`initialize` dentro de 10-30 s com env reduzido, skill presente, hooks (se instalados) presentes e confiaveis (se detectavel), duplicata de `[mcp_servers.omt]`.
7. Testes de contrato: fixtures de config.toml com comentarios, CRLF, tabela omt pre-existente, paths com espaco/acento (`C:\Users\Gabri...`).

## Riscos e incognitas

- App ChatGPT desktop: confirmado pela doc que usa a mesma config MCP (S1), mas S6 mostra divergencia na extensao IDE; testar manualmente em Windows. Skills no desktop: `@` mencionado em S2 e metadados de UI em `agents/openai.yaml`; hooks no desktop: desconhecido.
- A doc mudou de dominio e estrutura em 2026 (308); URLs podem mudar de novo. Fixar versao do Codex testada nos testes de contrato (nao registrada aqui).
- Estado de confianca de hooks e formato exato de `notify`/`readOnlyHint` nao lidos. Parte final (66k chars) de S4 nao lida (pode conter `[mcp_servers]` extras, `experimental`, `tool_suggest`).
- Windows: relatos S6/S8 sao nao oficiais; diagnostico exato (env, PATH de apps GUI) precisa de teste real. S7 so titulo.
- Escolha de lib TOML (validar apenas) e dependencia nova: decidir em ADR; alternativa sem dep e usar `codex mcp add`.
- Divergencia MASTER: caminho de skills; descricao da skill do Apendice B contem gatilho proativo ("antes de implementar") que contradiz Q-17.
