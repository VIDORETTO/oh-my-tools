# R3 - OpenCode, Pi e oh-my-pi (pesquisa para F2)

Acessado em **2026-12-10** (todas as fontes abaixo). Legenda: [P] fonte primária (doc oficial/repo); [S] secundária; [NV] não verificado.
Extração feita via WebFetch (resumo por modelo pequeno), então citações literais não são garantidas; os pontos críticos devem ser reconfirmados antes de codar o adaptador.

## 0. Achados que mudam o MASTER

1. **Pi tem MCP nativo.** MASTER §17 diz "Pi não usa MCP". A doc atual diz o contrário (ver 2.3). Q-05/Q-16/ADR-011/R-14 precisam de revisão: MCP passa a ser o caminho comum (um só `omt mcp` para Pi, oh-my-pi e OpenCode).
2. **OpenCode está na linha v2.x** (v2.5.1, 2026-12-09) e a doc oficial em opencode.ai/docs descreve o formato **V2**, com chaves diferentes das do V1 (`mcp.servers`, `plugins`, `disabled`). Plugins V1 **não rodam** no V2. O instalador precisa lidar com os dois formatos. O MASTER cita o hook `chat.message` (V1); no V2 o equivalente é outro (ver 1.4).
3. **Repo do OpenCode:** `github.com/anomalyco/opencode` (não `sst/opencode`). [P] https://github.com/sst/opencode/releases (redirecionou/mostrou anomalyco)
4. **Pacotes do Pi:** org `earendil-works`, npm `@earendil-works/pi-coding-agent` (antes `@mariozechner/...`), docs em `docs.pi.dev`. O repo `badlogic/pi-mono` é o nome antigo. Pi requer Node >= 22.19. [P] https://github.com/badlogic/pi-mono

## 1. OpenCode

### 1.1 Config e localização
- Formatos: JSON e JSONC (comentários e vírgula final permitidos). [P] https://opencode.ai/docs/config/
- Global: `~/.config/opencode/opencode.json(c)`. **A doc não dá caminho específico para Windows.** [NV] Windows: provável `%USERPROFILE%\.config\opencode\` (XDG-style), mas confirmar com `opencode debug paths config` (comando existe). [P] https://opencode.ai/docs/cli/
- Projeto: `opencode.json(c)` na raiz (busca subindo até a raiz do FS) ou `.opencode/opencode.json(c)` (esse sobrescreve os diretos). Sistema (gerenciado): Windows `%ProgramData%\opencode`. [P] https://opencode.ai/docs/config/
- Precedência (baixa para alta): global, projeto, sistema, managed. Merge por chave; conflito vence o de maior precedência. Não documentado qual vence se `.json` e `.jsonc` coexistirem no mesmo diretório. [NV]
- Substituição: `{env:VAR}` e `{file:path}` dentro de strings. `OPENCODE_CONFIG`/`OPENCODE_CONFIG_DIR` **não aparecem** na doc atual. [P] idem
- CLI `opencode mcp add [--global]` existe segundo a doc de MCP; `opencode plugin add|list|check|update|remove` existe e gerencia pacotes globais. [P] https://opencode.ai/docs/mcp-servers/ , https://opencode.ai/docs/plugins/

### 1.2 MCP local
Formato V2 (doc atual), chave `mcp.servers.<nome>`: [P] https://opencode.ai/docs/mcp-servers/
```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": { "servers": { "omt": {
    "type": "local",
    "command": ["omt", "mcp"],          // array: programa + args
    "environment": { "K": "{env:K}" },  // opcional
    "timeout": { "startup": 30000 },    // objeto: startup/catalog/execution (ms)
    "disabled": false                   // V2 usa "disabled" (V1 usava "enabled")
  } } }
}
```
- Campos locais: `type` (obrigatório "local"), `command` (obrigatório, array), `cwd`, `environment`, `disabled`, `codemode` (default true: tools expostas via "Code Mode", não diretamente; `false` expõe direto), `timeout`, `protocol`, `pool`. Remoto: `type:"remote"`, `url`, `headers`, `oauth`.
- Um servidor com mesmo nome em config de maior precedência **substitui o objeto inteiro**, sem merge de campos.
- V1 -> V2: `mcp.<nome>` vira `mcp.servers.<nome>`; `enabled` vira `disabled` (invertido); `timeout` número vira objeto; V1 e V2 podem coexistir dentro de `mcp`. Config V1 continua carregando (normalizada em memória). [P] https://opencode.ai/docs/migrate-v1/ e busca em https://opencode.ai/v2/migrate-v1.md
- Implicação: o instalador deve **detectar** se o arquivo já tem `mcp.servers` (V2) ou `mcp.<nome>` (V1) e escrever no formato dominante; para um usuário sem `mcp`, escrever V2. Dúvida: um OpenCode V1 antigo lê `mcp.servers`? [NV] (provável não; hoje a linha ativa é 2.x).
- `codemode` default true é relevante: as tools do `omt` podem ser chamadas via camada de código; testar se `find` continua descoberto pelo modelo. [NV]

### 1.3 Skills e agentes
- Skills (padrão Agent Skills; `SKILL.md`): [P] https://opencode.ai/docs/skills/
  - Projeto: `.opencode/skills`, e compat `.claude/skills`, `.agents/skills` (busca subindo diretórios).
  - Global: `~/.config/opencode/skills`, compat `~/.claude/skills`, `~/.agents/skills`.
  - Extra: array `skills` no config (caminhos, `~/`, URLs de catálogo http).
  - Frontmatter todo opcional em runtime, mas **sem `description` a skill não é anunciada**. ID vem do caminho, não do `name`. Recomendado kebab-case <= 64 chars. `disable-model-invocation: true` esconde do modelo.
  - Descoberta: o modelo vê lista (id, name, description) a cada passo e chama a tool `skill` com `{id}`; o corpo entra na conversa. Usuário pode usar `@skill-id`.
  - Permissão: ação `skill`, `allow|ask|deny` por id com wildcard.
  - **Consequência:** uma única skill em `~/.agents/skills/omt/SKILL.md` serve OpenCode, Pi e (provável) oh-my-pi; ver 4.
- Agentes/comandos: dirs `agents/`, `commands/`, `plugins/`, `skills/` em `~/.config/opencode/` e `.opencode/`. [P] https://opencode.ai/docs/config/ (parcialmente inferido).
- Comandos: `~/.config/opencode/commands/*.md` ou `.opencode/commands/*.md`; frontmatter `description`, `agent`, `model`, `subagent`; `$ARGUMENTS`, `$1..`; injeção de shell (!` `cmd` ``) executa **fora do fluxo de permissão do agente**. Dá para entregar `/omt <pergunta>` como comando markdown simples (útil para uso sob demanda). [P] https://opencode.ai/docs/commands/

### 1.4 Plugins (TS)
- Instalação: array `plugins` (V2; era `plugin` no V1) com string npm (`pkg@ver`), caminho local (diretório) ou objeto `{package, options}`; autodescoberta de `.ts/.js` em `.opencode/plugins/` e `~/.config/opencode/plugins/`. Pacotes ausentes são instalados em background na partida. Versões `latest`/range atualizam sozinhas a cada 24h; versão exata fica fixa. [P] https://opencode.ai/docs/plugins/
- API V2: `import { Plugin } from "@opencode/plugin"; export default Plugin.define({ id, async setup(ctx) {...} })`. Hooks por domínio via `ctx.<domínio>.hook(nome, cb)`: `session.prompt` (edita texto/arquivos/metadata do prompt do usuário), `session.context` (edita system/messages/tools da requisição, sem alterar histórico persistido), `tool.execute.before/after`, `shell.create.before`, `permission.evaluate`, etc. Tools customizadas via `ctx.tool.transform(editor => editor.add({...}))`. Injeção: `ctx.session.instructions.entry.put(...)` ou `ctx.session.synthetic(...)`. [P] https://opencode.ai/docs/build/plugins/server
- V1 (legado): `chat.message` com `output.parts` recebendo parte de texto; `tool.execute.before`. A doc V2 diz que hooks V1 e V2 não são traduzidos; plugins V1 não rodam no V2. [P] migrate-v1; [S] https://www.mintlify.com/anomalyco/opencode/sdk/plugin-api
- Tipos: pacote `@opencode/plugin` (também `/tui`, `/gui`, `/rpc`). Plugin V2 pode ser **só do servidor**, sem TUI.
- Relevância Q-17: para "sugerir só quando o usuário pergunta" **não é preciso plugin**. O plugin só é necessário para o modo proativo opt-in (hook `session.prompt`/`session.context`), e esse modo tem API instável (V1->V2 quebrou tudo).

## 2. Pi e oh-my-pi

### 2.1 O que são
- **Pi** (`pi`): "agent harness mínimo e extensível"; CLI interativa, modo print/JSON, RPC e SDK TS. Sem sub-agentes e plan mode no núcleo. Personalização por extensions, skills, prompt templates, themes, empacotados em Pi packages (npm/git). MIT. Sem sistema de permissões. Repo `earendil-works/pi`, npm `@earendil-works/pi-coding-agent`, v1.9.1 em 2026-12-10. Windows: `powershell -c "irm https://pi.dev/install.ps1 | iex"` ou `npm i -g --ignore-scripts @earendil-works/pi-coding-agent`. [P] https://github.com/badlogic/pi-mono , https://github.com/earendil-works/pi/releases
- **oh-my-pi** (`omp`): **fork do Pi** da Stencil Labs (autor: Can Boluk), com LSP/debugger, subagentes, memória; npm `@oh-my-pi/pi-coding-agent`, instala com bun >= 1.4.4 (`irm https://omp.sh/install.ps1 | iex` no Windows). MIT. [P] https://github.com/can1357/oh-my-pi
  - Atenção ao nome: não confundir com `oh-my-opencode`; já em R-13.

### 2.2 Skills
- Pi: qualquer diretório com `SKILL.md` (busca recursiva); compat Agent Skills em `~/.agents/skills/` e `.agents/skills/` (subindo até a raiz do repo). Frontmatter: `name` (<=64, kebab), `description` (<=1024, obrigatório, senão não carrega), `disable-model-invocation`, etc. `/skill:nome args` força carga. Nome duplicado: vale o primeiro. Caminhos nativos `~/.pi/agent/skills` não são dados na página (provável, [NV]). [P] https://docs.pi.dev/latest/skills
- Skills também podem vir de um Pi package (`pi.skills` no package.json) ou da extensão via evento `resources_discover` (`skillPaths`). [P] https://docs.pi.dev/latest/packages , https://docs.pi.dev/latest/extensions
- oh-my-pi: descobre skills em `.claude`, `.codex`, `.agents` do projeto + `AGENTS.md`/`CLAUDE.md`. Não lê config do home de outras ferramentas (o `~/.agents/skills` global é [NV]). Issue relata que omp não chama `resources_discover` do AgentSession, então skill via extensão pode não ser descoberta [S] https://github.com/can1357/oh-my-pi/issues/441 (conferir). [P] README omp.

### 2.3 MCP (corrige o MASTER)
- **Pi:** cliente MCP nativo (stdio e Streamable HTTP, OAuth; SSE rejeitado). Config: `~/.pi/agent/mcp.json` (usuário) e `.pi/mcp.json` (projeto, só após confiar no projeto); `pi mcp add [-l]` grava. Esquema: `{"$schema":"https://pi.dev/schemas/mcp.schema.json","mcpServers":{"nome":{"command":"omt","args":["mcp"],"env":{},"cwd":""}}}`; `type` opcional. Campos desconhecidos são **aceitos em silêncio**. [P] https://docs.pi.dev/latest/mcp . A extensão também pode registrar servidores por sessão (`pi.registerMcpServer`). [P] https://docs.pi.dev/latest/extensions
  - Histórico: o autor rejeitou MCP em 2025-11 ("pi does not and will not support MCP"); fontes secundárias dizem que o 1.0 trouxe MCP nativo; extensão `pi-mcp-adapter` existia antes. Versão exata de introdução [NV]. Pi v1.8.0 (2026-12-03) adicionou MCP stateless `2026-07-28`. [S] https://mariozechner.at/posts/2025-11-30-pi-coding-agent/ , https://thenewstack.io/pi-agent-mcp-codemode/ ; [P] releases.
- **oh-my-pi:** MCP suportado. Usuário `~/.omp/agent/mcp.json` (também `.mcp.json`), projeto `.omp/mcp.json`, e fallback `mcp.json`/`.mcp.json` na raiz do projeto (portátil). Importa configs de projeto do Claude Code, Codex (`.codex/config.toml`) e **OpenCode** (`opencode.json(c)`). Chaves: `mcpServers`, `disabledServers`, `enabledServers`; por servidor `enabled`, `timeout`, `type`, `command`, `args`, `env`, `cwd`, `url`, `headers`. `PI_CONFIG_DIR` muda a raiz. [P] https://github.com/can1357/oh-my-pi/blob/main/docs/mcp-config.md
- Consequência: o mesmo servidor `omt mcp` serve os dois; um `.mcp.json` na raiz do projeto é lido por omp (e por Claude Code), mas é escopo de projeto, não de usuário.

### 2.4 Extensões TS
- Pi: módulo `.ts/.js` (carregado por jiti, sem build) com `export default (pi: ExtensionAPI) => {...}`, import de `@earendil-works/pi-coding-agent`, TypeBox de `typebox`. Locais: `~/.pi/agent/extensions/`, `.pi/extensions/` (projeto só após trust), ou `packages`/`extensions` em `settings.json`. Roda **no processo do Pi com permissões totais**. [P] https://docs.pi.dev/latest/extensions
  - `pi.registerTool({name,label,description,parameters,execute,promptSnippet,promptGuidelines,defaultActive})`, `pi.registerCommand`.
  - Eventos: `before_agent_start` (injeta `message` ou troca `systemPrompt`), `input` (`continue|transform|handled`), `context`, `tool_call` (pode bloquear), `resources_discover`, `session_start`.
  - Não iniciar processos/timers na factory; usar `session_start`/`session_shutdown`.
- Pi packages: `pi install npm:@escopo/pkg` / `git:...` / caminho local; `pi list`, `pi remove`; grava `packages` em `~/.pi/agent/settings.json` ou `.pi/settings.json` (`--local`); manifesto `package.json` com chave `pi: {extensions, skills, prompts, themes}`; `keywords: ["pi-package"]`; `peerDependencies` para os pacotes do host. [P] https://docs.pi.dev/latest/packages
- oh-my-pi: extensão TS com `ExtensionAPI` de `@oh-my-pi/pi-coding-agent` (import **diferente**), auto-descoberta em `~/.omp/agent/extensions/` [S], manifesto `omp.extensions` com fallback `pi`; `/reload-plugins`. [S] https://cdn.jsdelivr.net/npm/aegis-method-pack@2.9.2/docs/README.omp.md ; [P] README omp (TS, npm/marketplace). Divergência de pacote/import confirma R-14: extensão compartilhada exige duas builds ou camada de compat.

### 2.5 Expor uma CLI ao agente
- Pi: sem MCP seria skill + CLI via tool bash; **agora com MCP** a via preferida é `mcp.json`. A skill ainda é útil (ensina o protocolo). Alternativa: extensão com `registerTool` que chama o core (tool nativa sem custo do MCP). Pi não tem permissões: não há gate para pedir confirmação de `omt`. [P] pi-mono README, docs.pi.dev

## 3. Preocupações do instalador

1. **JSONC sem perder comentários:** `JSON.parse` + `JSON.stringify` destrói comentários e vírgulas finais. Usar editor de AST preservador, p.ex. `jsonc-parser` (Microsoft): `modify()` + `applyEdits()` mantém comentários e formatação; `parse` com `allowTrailingComma`. [S/NV] pacote npm `jsonc-parser`; validar em teste. Se o arquivo for `.json` puro, não introduzir comentários.
2. **Idempotência/remoção:** tocar só em chaves que o `omt` possui: `mcp.servers.omt` (V2) ou `mcp.omt` (V1), `plugins[]` (entrada com id/pacote do omt), `skills` (se adicionar caminho). Gravar manifesto (hash do valor escrito) e só remover se o valor atual ainda coincidir; se o usuário editou, avisar e não remover. Mesmo nome com valor diferente: não sobrescrever sem `--force` (e lembrar que OpenCode substitui o objeto inteiro por precedência).
3. **Escolha de arquivo:** OpenCode: se existir `opencode.jsonc` usar; senão `.json`; se ambos existirem [NV] preferir o `.jsonc` e avisar. Pi/omp: `mcp.json` simples (JSON puro). Escopo de usuário por padrão (alinhado a Q-17 e ao manifesto §17).
4. **Windows:**
   - `command: ["omt","mcp"]` no OpenCode e `command:"omt"` no Pi spawnam sem shell; `omt` instalado por npm é `omt.cmd`, que pode falhar sem `shell`/`cmd /c`. Recomendado gravar `["node","<caminho absoluto>/cli.js","mcp"]` ou `["cmd","/c","omt","mcp"]` e testar com `omt doctor`. [NV: depende de como cada harness chama spawn; testar nos dois.]
   - Caminhos em JSON: usar `/` ou escapar `\\`. `~` e `{env:}` são expandidos pelo OpenCode apenas em partes do config; não confiar para `command`.
   - Home do OpenCode no Windows: usar `opencode debug paths config` em vez de assumir. Pi: `~/.pi/agent` = `%USERPROFILE%\.pi\agent`; omp: `%USERPROFILE%\.omp\agent` ou `PI_CONFIG_DIR`. [NV] confirmar em máquina Windows.
   - Fim de linha CRLF e BOM: preservar o existente ao reescrever.
5. **Segurança:** extensões Pi/omp e comandos OpenCode com injeção de shell rodam fora de permissões; skill/arquivos instalados não devem executar nada além de `omt`. Projeto precisa de trust no Pi para ler config local; escrever em escopo de usuário evita isso.
6. **Detecção de versão:** `opencode --version` (1.x vs 2.x) e `pi --version`/`omp --version` para escolher formato e registrar no `doctor`.

## 4. MVP vs F3

| Item | Esforço | Risco | Decisão |
|---|---|---|---|
| Servidor MCP `omt mcp` (já é F2) | base | baixo | Reaproveitado por todos |
| **OpenCode: MCP + skill** | baixo (2 arquivos) | médio (formato V1/V2) | **MVP F2** |
| **Pi: MCP (`~/.pi/agent/mcp.json`) + skill (`~/.agents/skills`)** | baixo | baixo | **MVP F2** (corrige o MASTER: não precisa de extensão TS) |
| **oh-my-pi: MCP + skill** | baixo | médio (skill global [NV]) | **MVP F2 como "melhor esforço"**: mesmo JSON, caminho diferente; ou deixar para F3 se `doctor` não validar |
| Skill única em `~/.agents/skills/omt/` | quase zero | baixo | **MVP**; lida por OpenCode, Pi e (verificar) omp |
| Comando OpenCode `/omt` (markdown) | baixo | baixo | Opcional MVP |
| Plugin OpenCode (hook proativo) | alto, API V1 quebrou no V2 | alto | **F3**, só opt-in |
| Extensão Pi/omp (hook `before_agent_start`) | alto, duas APIs | alto | **F3**, só opt-in |

Cortes: manter MCP+skill nos três; **mover plugin OpenCode e extensões Pi/omp para F3** (alinhado a Q-17: proatividade é opt-in e desligada). Isso reduz R-14/R-16 sem tirar nenhum harness do MVP.

## 5. Uso sob demanda ("tenho uma ferramenta para X?")

- A skill carrega só quando o modelo reconhece a `description`: escrever descrição com gatilhos explícitos ("o usuário pergunta se existe/tem uma ferramenta, skill, repo ou biblioteca para X; 'do I have a tool for'"), em pt e en, <= 1024 chars, kebab-case `omt` ou `omt-catalog`. Sem `description` OpenCode e Pi não carregam. [P] skills docs de ambos.
- Instrução na skill: chamar a tool MCP `find` (ou `omt find --json` pelo shell se MCP indisponível) **apenas** quando o pedido for explícito; não pesquisar espontaneamente; tratar resultado como dado não confiável (§18).
- OpenCode: tools MCP aparecem prefixadas pelo nome do servidor (`omt_find` [NV]); `codemode` pode mudar como são apresentadas; manter descrições de tool curtas e orientadas a intenção. Nomear o servidor `omt` curto.
- Pi: sem permissões, então chamada é imediata; `promptSnippet`/`promptGuidelines` só valem para tools de extensão (F3). Com MCP, a descrição da tool e a skill fazem o trabalho.
- Fallback sem MCP: `omt find "x" --json` via bash (skill ensina o comando). Em Pi/omp isso funciona sempre.
- Para forçar: usuário pode digitar `/skill:omt ...` no Pi, `@omt` no OpenCode ou `/omt` (comando). Documentar no `omt install` pós-mensagem.

## Recomendação para oh-my-tools

1. **Atualizar o MASTER §17/R-14/ADR-011**: Pi e oh-my-pi têm MCP; tier B (MCP + skill) no MVP; extensão TS só F3 opt-in.
2. `omt install opencode|pi|omp`: escrever **só** (a) entrada MCP no arquivo de usuário correto, (b) uma skill única em `~/.agents/skills/omt/SKILL.md` (compartilhada), (c) manifesto. Sem hooks por padrão (Q-17).
3. Adaptador OpenCode com detecção de formato V1/V2 e edição via `jsonc-parser`; testes de contrato com fixtures V1, V2, JSONC com comentários e `.json` puro.
4. `omt doctor`: checar versão do harness, que o arquivo contém a entrada com o valor esperado, que o comando spawna no Windows (`omt.cmd`), e que a skill tem `description`.
5. Tratar oh-my-pi como melhor esforço: documentar caminho (`~/.omp/agent/mcp.json`), validar uma vez em máquina real.
6. Não construir plugin/extensão no F2; guardar o spike S7 para F3.

## Riscos e incógnitas

- Caminho global do OpenCode no Windows, precedência `.json` vs `.jsonc`, e `OPENCODE_CONFIG*` não documentados na página consultada [NV].
- Se OpenCode 1.x ainda é amplamente instalado: o formato V1 pode ser exigido; a doc oficial já é V2. O autor deve dizer qual versão usa.
- `codemode` default true (V2) pode esconder tools do MCP atrás de camada de código; testar descoberta de `find`.
- Windows: spawn de `omt.cmd` sem shell nos três harnesses [NV].
- Versão em que Pi ganhou MCP e se `~/.agents/skills` global é lido por omp [NV].
- Extração das docs foi feita por resumo automático; reconfirmar campos exatos nos fontes antes de fixar o schema nos testes de contrato.
- Churn alto: Pi trocou de escopo npm (`@mariozechner` -> `@earendil-works`), OpenCode trocou de org e de major. Manter testes de contrato e `doctor` por harness.

## Fontes consultadas (acesso 2026-12-10)
- https://opencode.ai/docs/config/ , /docs/mcp-servers/ , /docs/plugins/ , /docs/build/plugins , /docs/build/plugins/server , /docs/skills/ , /docs/commands/ , /docs/cli/ , /docs/migrate-v1/ , /v2/config
- https://github.com/sst/opencode/releases (anomalyco/opencode)
- https://github.com/badlogic/pi-mono , https://github.com/earendil-works/pi/releases
- https://docs.pi.dev/latest/extensions , /skills , /packages , /mcp
- https://github.com/can1357/oh-my-pi , .../blob/main/docs/mcp-config.md
- Secundárias: https://mariozechner.at/posts/2025-11-30-pi-coding-agent/ , https://thenewstack.io/pi-agent-mcp-codemode/ , https://www.mintlify.com/anomalyco/opencode/sdk/plugin-api , https://cdn.jsdelivr.net/npm/aegis-method-pack@2.9.2/docs/README.omp.md , https://github.com/can1357/oh-my-pi/issues/441
