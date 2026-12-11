# R4: SDK MCP em TypeScript e mapa do codebase para o planejamento do F2

Data da pesquisa: 2026-12-10. Escopo: leitura apenas. Fontes do MASTER = `MASTER.md` (v0.4); código = `packages/*` no commit `a2d4bf3`.

## A. SDK MCP TypeScript

### A.1 Versão e spec (acessado em 2026-12-10)

| Item | Valor | Fonte |
|---|---|---|
| Revisão **current** da spec | **2026-07-28** (draft/final anteriores: 2025-11-25 e antes, com `initialize`) | https://modelcontextprotocol.io/specification/versioning |
| SDK v2 (linha estável, branch `main`) | `@modelcontextprotocol/server` **2.5.0** e `@modelcontextprotocol/client` **2.5.0** (modificados 2026-12-08); `@modelcontextprotocol/core` 2.5.0; `@modelcontextprotocol/node` 2.1.2 (HTTP, só F7) | `npm view` em 2026-12-10; https://github.com/modelcontextprotocol/typescript-sdk |
| SDK v1 | `@modelcontextprotocol/sdk` **1.32.2** (dist-tag `latest` ainda aponta para ele; modificado 2026-10-23). Só correções por >= 6 meses após o v2 (lançado 2026-07-27) | `npm view @modelcontextprotocol/sdk`; README do repo |
| Aviso de maturidade | O README e o `index` chamam o v2 de "stable release line"; o `llms-full.txt` e o título das páginas ainda dizem "v2 beta". Tratar a API como estável com cautela: fixar versão exata | https://ts.sdk.modelcontextprotocol.io/v2/ |

**Decisão recomendada:** usar **v2 (`@modelcontextprotocol/server` 2.5.0, versão exata fixada)**, não o v1. Motivos: o MASTER (§9.6, ADR-001) mira a spec 2026-07-28; o v1 só fala 2025; o v1 entra em manutenção. O `latest` do `@modelcontextprotocol/sdk` engana: o nome do pacote mudou. Corrigir o texto do MASTER ("SDK oficial") para citar os pacotes novos.

### A.2 Pegadas e compatibilidade

- **Node:** `engines >=20` (server e client). O projeto exige >= 24.15 (por `node:sqlite`), sem conflito. ESM-first, build CJS também.
- **Dependências do `@modelcontextprotocol/server`:** `zod ^4.2.0`, `@opentelemetry/api ~1.9.0`, `@modelcontextprotocol/core`. Só 3 diretas. O repo já usa `zod 4.6.7` (core), então haverá **uma única cópia de zod**, e os mesmos esquemas servem a CLI, ao MCP e aos arquivos (§9.6). **Zod 3 não é suportado** (a falha só aparece em `tools/list`, em runtime). Zod 4.0/4.1 perdem `.describe()` no JSON Schema. O `client` (devDependency, para testes) traz `jose`, `cross-spawn`, `eventsource`, `pkce-challenge`: só em testes, não no pacote publicado. O validador de JSON Schema é AJV (`Ajv2020`) no Node; o v2 aceita Standard Schema (Valibot, ArkType), mas o repo já tem zod.
- **Peso do supply chain (§18.1):** aceitável (poucas dependências); lockfile e `npm audit` na CI.

### A.3 Servidor stdio com ferramentas (v2)

```ts
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server';        // entry que serve 2026-07-28 e 2025
import * as z from 'zod/v4';
const handle = serveStdio(() => {
  const server = new McpServer({ name: 'oh-my-tools', version }, { instructions: '...' /* ver nota */ });
  server.registerTool('find_capabilities', {
    title: '...', description: '...',
    inputSchema: z.object({ goal: z.string(), keywords_en: z.string().optional(), limit: z.number().int().min(1).max(50).optional() }),
    outputSchema: FindResultSchema,           // zod do core serve direto
    annotations: { readOnlyHint: true, idempotentHint: true },
  }, async (args, ctx) => ({ structuredContent: result, content: [{ type: 'text', text: compact }] }));
  return server;
});
```

Fatos verificados nas páginas v2:
- `serveStdio(factory, { legacy: 'serve'|'reject', onerror, transport, maxSubscriptions })` devolve `StdioServerHandle { close() }`. **Padrão `legacy: 'serve'`**: clientes 2025 (`initialize`) são atendidos pela mesma fábrica. Um `new McpServer + server.connect(new StdioServerTransport())` (de `@modelcontextprotocol/server/stdio`) **só serve clientes 2025**; clientes fixados em 2026-07-28 não conectam. Logo, usar `serveStdio` (https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio.md; https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/server/server/serveStdio.html; guia de migração https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2).
- **API**: `.tool()/.resource()/.prompt()` removidos; usar `registerTool/registerResource/registerPrompt`. `registerResource` exige o argumento de metadados (`{}`). Sem `inputSchema`, o primeiro argumento do callback é o contexto. O 2º argumento do handler é `ctx` (`ctx.mcpReq`, `ctx.http` é `undefined` no stdio). `McpError` virou `ProtocolError`.
- **Saída estruturada:** `outputSchema` no config; devolver `structuredContent` (validado em runtime antes de sair) e `content` (pode ser omitido: o SDK gera o bloco de texto com o JSON). Tipar com `ToolCallback<typeof in, typeof out>`. Erros de negócio: `isError: true` (não validado contra o `outputSchema`). Em conexões 2026-07-28, `CallToolResult.content` é estrito; em legadas, o padrão é `[]`.
- **Annotations** (`readOnlyHint`, `destructiveHint`, `idempotentHint`) são só dicas para o cliente; úteis para auto-aprovação das ferramentas de leitura (find/get/status).
- **Resources:** `registerResource(name, uri|ResourceTemplate, {}, cb)`; `new ResourceTemplate('omt://capability/{id}', { list: undefined })`; URI desconhecido em `resources/read` devolve `-32602`. **Prompts:** `registerPrompt(name, {argsSchema}, cb)` devolve `messages`.
- **`instructions`:** na spec 2026-07-28 é campo opcional do `DiscoverResult` de `server/discover` (https://modelcontextprotocol.io/specification/2026-07-28/server/discover). Nas páginas v2 do SDK **não encontrei** a documentação da opção; fontes terciárias (Context7) mostram `new McpServer(info, { instructions })`. **Verificar nos `.d.ts` do pacote instalado** antes de fixar o desenho (ponto de S6). Clientes podem ignorar: serve só como reforço (como o MASTER já diz).
- Logging/sampling/roots estão **deprecated** (SEP-2577) mas funcionam; sampling já não é usado (ADR-001). Não usar `server.sendLoggingMessage`.

### A.4 Regras de logging no stdio

- **stdout é o canal JSON-RPC.** Qualquer `console.log` quebra o parser do host (linha não-JSON antes do `initialize`). Tudo vai para **stderr** (`console.error`) ou para `logs/audit.jsonl`.
- Consequências no repo: (1) o código do `omt mcp` não pode usar o `io.stdout` do `run()` para nada além do transporte; (2) nada em `core`, `embeddings`, `source-github` pode escrever em stdout (hoje o core não escreve, pelo contrato "never writes output"; **testar por lint/teste que `process.stdout.write` não é chamado**); (3) avisos do Node (`ExperimentalWarning` de `node:sqlite`) vão para stderr, ok; (4) `bin.ts` roda `.ts` direto via type stripping; confirmar que nenhum aviso/banner vai para stdout; (5) `maxBufferSize` do transporte padrão: 10 MB; mensagem maior fecha a conexão.
- Encerramento: EOF no stdin fecha sozinho; requisições em voo são abortadas. Liberar timers em `server.server.onclose`.

### A.5 Teste em processo com vitest

- `import { InMemoryTransport, Client } from '@modelcontextprotocol/client'`; `const [c, s] = InMemoryTransport.createLinkedPair(); await server.connect(s); await client.connect(c);` depois `client.listTools()`, `client.callTool({ name, arguments })`, `client.readResource`, `client.getPrompt`. As duas metades do par devem vir do **mesmo pacote** (um pacote por arquivo de teste). Fonte: https://ts.sdk.modelcontextprotocol.io/v2/testing.md.
- **Armadilha:** `createLinkedPair` só cobre a era **2025**. Para cobrir 2026-07-28 em processo, o SDK indica `handler.fetch` (o handler HTTP, `createMcpHandler`). Plano: teste de contrato em duas camadas: (a) in-memory 2025 para a lógica das 7 ferramentas; (b) um teste de processo real (`spawn omt mcp`, `StdioClientTransport`, cliente v2 com `versionNegotiation` auto) como smoke da era 2026 e da regra "nada em stdout". Já existe precedente: `packages/cli/test/sync-process.test.ts`.
- Dependência de teste: `@modelcontextprotocol/client` como devDependency do pacote `mcp` (traz jose, eventsource etc., só dev).

### A.6 Mudanças recentes que afetam o desenho

1. Nome do pacote mudou (v1 `@modelcontextprotocol/sdk` para v2 `@modelcontextprotocol/server`); import do stdio é subpath. Codemod: `npx @modelcontextprotocol/codemod@latest v1-to-v2`. Como o repo parte do zero, ignorar o v1 e os tutoriais antigos (muitos mirrors mostram `@modelcontextprotocol/sdk/server/mcp.js`).
2. Spec 2026-07-28: versão por requisição em `_meta` (`io.modelcontextprotocol/protocolVersion`), `server/discover` obrigatório, sem handshake obrigatório; clientes antigos continuam via `initialize` (`legacy: 'serve'`). Listagens têm `ttlMs`/`cacheScope`.
3. `server/discover` é onde as `instructions` vivem na era nova; na 2025 elas iam no resultado do `initialize`. O SDK abstrai, mas os dois caminhos precisam de teste.
4. Cancelamento e sessões mudaram (HTTP), irrelevante para stdio/MVP.

### A.7 Incógnitas que o S6 precisa fechar (não achei na documentação)

- Qual era (2025-11-25 ou 2026-07-28) cada cliente do MVP usa hoje: Claude Code, Codex CLI, ChatGPT desktop, OpenCode. Não verificado aqui.
- Onde exatamente fica `instructions` na API v2 e se Claude Code a exibe.
- Latência de partida a frio de `omt mcp` (Node + `node:sqlite` + zod + SDK) e se o `.ts` direto com type stripping é aceitável como `command` de config de harness (ou se vale compilar para `dist/`; hoje os pacotes exportam `src/*.ts`, `private: true`).

---

## B. Mapa do codebase para o F2

### B.1 Requisitos do F2 em escopo (MASTER §20 F2 + §7)

| ID | Uma linha |
|---|---|
| FR-INT-01 | Servidor MCP stdio com no máximo 7 ferramentas (§16.1), definições <= 1.500 tokens (NFR-06). |
| FR-INT-03 | Skill universal (Agent Skills, inglês) + trechos opcionais AGENTS.md/CLAUDE.md/GEMINI.md. |
| FR-INT-04 | Injeção proativa (fast-path) por harness: hook Claude Code; hook Codex/ChatGPT desktop (S4); plugin OpenCode `chat.message`; extensão Pi/oh-my-pi (S7). **Opt-in pela Q-17.** |
| FR-INT-05 | `omt install/uninstall <harness>` idempotente e reversível (manifesto do que mudou, hooks em escopo de usuário) + `omt doctor`. |
| FR-REC-02 | Re-rank por preferências, regras, origem, saúde, compatibilidade, histórico (aqui: preferências, origem, saúde, histórico básico; compatibilidade é F4). |
| FR-REC-03 | Várias opções: até 3 no modo proativo, configurável no explícito. |
| FR-REC-04 | Gating: nível, limiar, orçamento por tarefa, cooldown, deduplicação, fail-open. **Opt-in (Q-17).** |
| FR-REC-05 | Nota quando alternativa não preferida é claramente superior. |
| FR-PRF-01..05 | Tipos boost/rule/block/permission/proactivity; escopos global/project/session; criação por conversa validada; precedência e conflitos (§14.3); arquivo TOML legível, list/explain/edit/remove por conversa e CLI. |
| FR-ANL-02 | Respeitar C1..C4 e permissões (`analyze_capability` devolve `requires_consent`; o pacote T3 completo é F4). |
| FR-EXT-05 | Manifesto opcional `.oh-my-tools.yaml` em repositórios próprios. |
| FR-EXT-08 | Anotações de intenção do usuário em capacidades (`omt note`, `record_feedback`). |
| FR-MEM-01 (básico) | Eventos sugerido, aceito, rejeitado (com motivo), analisado. |
| FR-SRC-09 (conversa) | Fontes em linguagem simples, alteráveis por conversa (`manage_preferences`/`catalog_status`) além do `omt config` (F1). |
| FR-SYN-04 | Sync preguiçosa: ao iniciar sessão MCP ou rodar hook, se o TTL passou, sincronizar em segundo plano sem bloquear. |
| FR-GOV-01, 02 | Explicabilidade ("por que", "o que você sabe sobre mim", com fontes); log de auditoria local (`audit.jsonl`: sync, análise, preferências, instalações). |
| Spikes | S4, S5, S6, S7 (ver B.5). |
| NFRs ativos | NFR-02 (hook p95 < 300 ms, timeout 1 s, fail-open), NFR-05/06/07 (tamanho de respostas/definições/injeção), NFR-11 (nunca bloquear o agente), NFR-14, NFR-15, NFR-16/17 (extensão e generalidade: adaptadores atrás de interface), R-06 (testes de contrato por harness). |

Fora do F2 (não puxar): T3 completo e write-back (FR-EXT-06, FR-ANL-01/03/04, F4), ambiente/compatibilidade (FR-ENV, F4), export/import/purge (FR-GOV-03, F4), memória completa e hooks pós-ferramenta (F5), MCP remoto (F7), Gemini/Cursor.

### B.2 O que o core já oferece e o que falta

Estado do core (`packages/core/src`): `createCatalog()` devolve `Catalog { paths, sync, find, show, status }` (ADR-011). Armazenamento: um SQLite via `node:sqlite` com migrações 001..007 (meta, catálogo, aliases, vetores). **Não existe** tabela de eventos, de anotações, de preferências nem log de auditoria. `config.toml` (smol-toml) tem `sources`, `toolkits`, `forks`, `index.vectors`; **não existe** `preferences.toml`. `OmtError` com códigos estáveis (sem `requires_consent`). Embeddings opcionais via import dinâmico. Lock de sync em arquivo.

| Ferramenta MCP | Já existe | Falta |
|---|---|---|
| `find_capabilities` | `catalog.find({goal, limit})` com híbrido/lexical, `why`, `flags`, `score`, `FindResultSchema` (zod, reaproveitável como `outputSchema`); pisos calibrados; origem oculta por fonte desligada | Parâmetros `keywords_en`, `project`, `mode` (explicit/proactive); `fit`; `note` (alternativa superior, FR-REC-05); `next`; re-rank por preferências (rule only/exclude, block, boost) e histórico (cooldown); itens `gone` hoje já filtrados? (conferir); orçamento de tokens NFR-05 (<= 600 tokens para 5 resultados: medir o formato); formatador compacto de texto (hoje só no CLI `find.ts`, mover para a camada compartilhada) |
| `get_capability` | `catalog.show(id, {level: summary|usage|full})`, aliases, `capability_not_found` com sugestões, `usage` com evidências `file@sha`, `provenance` | Mapear níveis (`summary/usage/full`) 1:1 (já iguais); anotações do usuário e eventos recentes no `full`; só reuso do core, quase nada novo |
| `analyze_capability` | Nada de T3. Há leitura de arquivos via API apenas dentro do sync (T2) | Decisão de escopo: no F2 só o **portão de consentimento** (C1: `requires_consent` + permissão `permission` por origem) e, no máximo, devolver o que o T2 já tem. Pacote T3 (FR-ANL-01/03) é F4. Precisa de `OmtErrorCode`/resultado `requires_consent` e de `PreferenceStore.permissionFor(origin, level)` |
| `save_capability_insight` | Nada | Write-back é F4 (FR-EXT-06). Em F2, ou omitir (e ficar com 6 ferramentas), ou implementar mínimo: gravar anotação com proveniência. Recomendo **registrar a ferramenta só com anotações de intenção (FR-EXT-08)** ou adiar (decidir no spec). Exige tabela `capability_insights` com `provenance` e `sha`, sanitização na entrada (conteúdo do agente também é não confiável, §18) |
| `manage_preferences` | `loadConfig/saveConfig`, `AVAILABLE_SOURCES`, `mergeToolkits`, `parseRepoName` (fontes/toolkit em linguagem simples, FR-SRC-09 CLI) | **Todo o módulo de preferências**: esquema zod (`boost/rule/block/permission/proactivity`, escopos global/project/session), leitura/escrita atômica de `preferences.toml` + `<projeto>/.oh-my-tools/preferences.toml`, precedência §14.3, detecção de conflitos, `list/add/update/remove/explain`, resumo do efeito, auditoria de cada mudança, aplicação no re-rank e nos filtros rígidos; mudança de fontes/toolkit por conversa chamando `saveConfig` |
| `record_feedback` | Nada | Tabela de eventos (`suggested/accepted/rejected(reason)/analyzed`) com projeto normalizado e harness; anotações de intenção ligadas à capacidade e indexadas no FTS (peso por campo; reindex quando a anotação muda); decaimento/cooldown (N dias por projeto); proposta de preferência fica no F5 |
| `catalog_status` | `catalog.status()` (última sync, pendências, erros, cota, contagens por origem/tier, por fonte); `catalog.sync()` com lock | `action: sync` em segundo plano e sem bloquear (hoje `sync()` espera tudo; precisa de modo "dispara e devolve", usando o lock e orçamento); `action: profile` ("o que você sabe sobre mim": preferências, fontes, contagens, com origem de cada item); `explain` de preferências fica em `manage_preferences` |

| Comando CLI novo | Já existe | Falta |
|---|---|---|
| `omt mcp` | Padrão de comando (`CliCommand.register`), `catalog()` lazy, `fail()` com JSON de erro | Pacote/servidor MCP; o comando precisa **não** escrever em stdout além do protocolo; `createCatalog` com `env` injetável já dá isolamento nos testes |
| `omt install/uninstall` | Nenhum adaptador. Há `resolveDataDir` (padrão para dirs por SO) e `Prompter` para perguntas | Interface `HarnessAdapter` (detect, plan, apply, remove, verify), manifesto de instalação (`install-manifest.json`), escrita idempotente de config MCP (JSON do Claude Code, `~/.codex/config.toml` via smol-toml, JSON do OpenCode), instalação da skill, hooks (opt-in), `--dry-run`, backup antes de editar, auditoria |
| `omt doctor` | `status()`, `SourceAdapter` auth status (`omt auth status`), checagem de embeddings carregável | Checks por harness (arquivo existe, entrada MCP aponta para este `omt`, hook de projeto não confiável, versão do cliente), latência de `find`/partida do `omt mcp`, `--json`, códigos de saída |
| `omt hook <evento>` | Nada. `bin.ts` carrega commander + clack inteiros | Entrada mínima: ler JSON do stdin, decidir, escrever JSON; **não passar pelo `run()` completo** (custo de partida, NFR-02), fail-open com timeout 1 s; opt-in; só nome/origem/resumo <= 120 caracteres sanitizados (§18.1) |
| `omt prefs` | `omt config` (fontes, toolkit, forks) como modelo de UX e testes | Subcomandos list/add/rm/explain/edit sobre o módulo de preferências; saída `--json` |
| `omt note` | Nada | Anotação de intenção por id (resolve alias via `show`); grava + reindexa (FR-EXT-08) |

Lacunas transversais: (1) **auditoria** (`logs/audit.jsonl`, redação de segredos, NFR-14); (2) migração 008+ (eventos, anotações, insights); (3) um resolvedor de **projeto** (remote git normalizado, cwd) para escopo `project`; (4) `Catalog` precisa de novos métodos ou de módulos irmãos (preferências, eventos) sem inflar a interface; (5) formatadores compartilhados de resposta (CLI, MCP, hook), hoje só no CLI.

### B.3 Mapa de módulos proposto

Seguindo §9.6 ("`core`, `cli`, `mcp`, `adapters/<harness>`, `sources/<fonte>`") e ADR-011 (camadas finas sobre o core):

```text
packages/
  core/            (existente) + novos módulos puros e sem I/O de protocolo:
    src/preferences/   schema.ts (zod), store.ts (toml atômico), precedence.ts, conflicts.ts, explain.ts
    src/feedback/      events.ts (tabela + repo), notes.ts (anotações + reindex)
    src/audit/         audit.ts (jsonl, redação)
    src/recommend/     rerank.ts (prefs/rule/block/histórico), gate.ts (níveis, cooldown, orçamento), format.ts (cards compactos, hook block)
    src/consent/       consent.ts (C0..C4, requires_consent)
    store/migrations/  008_events.sql, 009_notes.sql, ...
  mcp/             NOVO @oh-my-tools/mcp: createOmtServer(catalog, deps) -> McpServer; serve(); 7 tools + resources + prompts + instructions; só adapta (zod in/out, texto compacto). Dep: @modelcontextprotocol/server, zod, core.
  cli/             (existente) + commands: mcp.ts, install.ts, uninstall.ts, doctor.ts, hook.ts, prefs.ts, note.ts
  adapters/        NOVO @oh-my-tools/harness (interface HarnessAdapter + manifesto + escrita segura de config) e um subpacote por harness: claude-code, codex (cobre ChatGPT desktop), opencode, pi (e oh-my-pi se divergir). Cada um traz skill + config MCP + hook/extension template + testes de contrato.
  skill/           NOVO (ou assets em adapters): SKILL.md final em inglês (Apêndice B revisto pela Q-17) + trechos AGENTS/CLAUDE/GEMINI.
  embeddings/, source-github/   (existentes, inalterados)
```

Seams (pontos de troca nos testes):
- **Catalog/Preferences/Events por interface** injetada no servidor MCP e no hook: `createOmtServer({ catalog, prefs, events, audit, clock })`. Testes do MCP usam um catálogo de fixture (embedder determinístico já existe nos testes do core) e `OMT_DATA_DIR` temporário.
- **Camada de apresentação única** (`recommend/format.ts`): CLI `find`, MCP e hook usam o mesmo `FindResult` + formato; garante paridade (já há `parity.test.ts` no CLI como molde).
- **Adaptador de harness** com `FileSystem`/`HomeDir`/`ExecFn` injetados: testes de contrato lêem/escrevem num home falso (NFR-16, sem tocar `~/.claude`). Cada adaptador testa: detect, plano (diff), idempotência (2x = igual), uninstall devolve o estado original byte a byte, config pré-existente do usuário preservada.
- **Hook**: função pura `decide(input, deps) -> output|null` + fino `main(stdin, stdout)`; testes de contrato com JSON gravado por harness (R-06); medição de latência separada (processo real).
- **Processo longo (servidor MCP)** mantém o modelo de embeddings carregado (ADR-015 pede isso para o hook): o `omt mcp` pode servir de processo residente, mas o hook é outro processo; avaliar IPC local (socket) só se S4 exigir e só no modo proativo.

Pirâmide de testes: unidade (precedência, conflitos, gating, re-rank, TOML round-trip), integração in-memory (7 ferramentas via `InMemoryTransport`, schema de saída validado, orçamento de tokens medido com contador simples), processo real (`spawn omt mcp`: nada em stdout além de JSON-RPC, EOF encerra, era 2026), contrato por harness (arquivos e hooks), smoke manual entre harnesses (roteiro), `omt eval` na CI (inclui regressão do silêncio no `find` com preferências aplicadas).

### B.4 O que a Q-17 (sob demanda por padrão) muda

| Item | Plano do MASTER | Com a Q-17 |
|---|---|---|
| Nível padrão de proatividade (§13.3, §14.5 `proactivity`) | `contextual` | **`on_request`** é o padrão; `contextual`/`proactive` só por opt-in. O esquema `proactivity` fica; o valor inicial muda. Atualizar o exemplo `p-004` em §14.5 e a Q-13 |
| Hooks (FR-INT-04, §16.3) | Instalados por `omt install` | Código no escopo, **não instalado por padrão**: `omt install <h>` instala MCP + skill; `--proactive` (ou pergunta explícita em `init`) instala o hook. O `SessionStart` com sync preguiçosa (FR-SYN-04) pode rodar sem injeção (não é sugestão), mas é um hook: também opt-in, ou fazer a sync preguiçosa dentro do próprio `omt mcp` ao iniciar (sem hook), que é o caminho padrão |
| Gating (FR-REC-04) | Obrigatório no caminho padrão | Só no modo proativo. No explícito, o `find_capabilities(mode: explicit)` responde sempre que há relevância acima do piso (já calibrado no F1) e **não** aplica orçamento por tarefa/cooldown/dedup |
| Skill (Apêndice B) | "Quando consultar: antes de construir..." | Reescrever: consultar **quando o usuário pedir** ("tenho algo para isso?", "o que eu já tenho?", `/omt-find`). A seção "Quando consultar" proativa só existe se a proatividade estiver ligada nas preferências. Descrição do frontmatter também muda (hoje convida ao uso espontâneo), porque a descrição é o gatilho do harness |
| Instruções do servidor (<= 120 palavras) | Reforço da proatividade | Dizem "use quando o usuário perguntar por ferramentas existentes; não sugira sem ser pedido" |
| Prompts MCP / slash (`/omt-find`, `/omt-prefs`) | Extra | **Ganham peso**: são o gatilho explícito nos harnesses que os exibem |
| Critério de saída "precisão proativa >= 0,5" e 2 semanas de dogfooding | Geral | Vale só para quem liga a proatividade. Substituir no caminho padrão por: **taxa de busca útil** (SC-008 do F1: útil em >= metade das buscas aplicáveis, por consulta explícita), **silêncio correto no `find` explícito** (a resposta vazia honesta quando nada passa o piso), zero erro de protocolo/stdout, latência. Proposta: manter o número 0,5 como meta do **módulo opt-in** medida em um período separado e curto (1 semana com hooks ligados), sem bloquear o fechamento do F2 |
| H-004 (hook p95 < 300 ms), H-005 (skill espontânea), H-006 (gating) | Pré-requisitos de F2 | H-004/H-006 viram "opt-in, medir"; **H-005 perde a razão de ser** no caminho padrão (não queremos consulta espontânea). Substituir por: "o agente consulta quando o usuário pede, via MCP/skill, em cada harness" (taxa de acerto da invocação sob pedido) |
| Ordem dos adaptadores (§20) | Cada um com hook | Prioridade passa a **MCP + skill + config** por harness; hook/plugin/extensão depois. Pi/oh-my-pi (sem MCP) dependem de skill + CLI `--json`, que já é o caminho sob demanda: o que se corta é só a extensão de injeção (S7 reduz) |
| R-01, R-02 | Altos | Caem para o caminho opt-in |
| NFR-02, NFR-07 | Obrigatórios | Aplicam-se ao modo proativo; NFR-05/06 e NFR-11 seguem valendo para o padrão |
| FR-MEM-01 "sugerido" | Evento ao injetar | "Sugerido" passa a significar "devolvido ao usuário em resposta a um pedido"; `record_feedback` continua explícito |

### B.5 Spikes S4 a S7

| Spike | Deve responder | Importa sob a Q-17? |
|---|---|---|
| **S4** Injeção proativa | Latência e mecanismo de hook em Claude Code (`UserPromptSubmit`/`SessionStart`, `additionalContext`), Codex CLI (formato de injeção ainda 🔎), ChatGPT desktop (compartilha skills/hooks do Codex ou só MCP), OpenCode (`chat.message`); p95 do processo completo vs NFR-02; custo de carregar o modelo de embeddings (ADR-015) | **Rebaixado**: só sustenta o módulo opt-in. Manter uma versão enxuta: (a) **o que cada harness instala hoje para MCP/skill** (locais de config, formato, escopo), que é o que `omt install` precisa já; (b) uma medição de latência do hook em Claude Code, só se o autor quiser ligar a proatividade no dogfooding. Codex/ChatGPT/OpenCode hooks podem virar spike do módulo opt-in |
| **S5** Proatividade sem injeção | Frequência com que o agente consulta espontaneamente com só skill/instruções, por harness | **Quase irrelevante**: o padrão não quer consulta espontânea. Reaproveitar o protocolo para medir o contrário: com o pedido do usuário ("tenho algo para X?"), o agente chama `find_capabilities` (taxa de invocação correta) e **não** chama quando não pedido (falso espontâneo). Pode ser fundido ao smoke manual do S6 |
| **S6** Compatibilidade MCP | O SDK v2 com a spec 2026-07-28 funciona com os clientes atuais (provável 2025-11-25)? Versão do SDK e da spec alvo; onde fica `instructions`; partida a frio; Windows (`command`/`args` do `node`, `.ts` direto vs `dist`) | **Crítico e primeiro**: define o pacote `mcp` e o `omt install`. Saída: SDK 2.5.0 fixado, matriz cliente x era, `legacy: 'serve'`, teste de processo real em Windows |
| **S7** Pi e oh-my-pi | API de extensão para injetar contexto antes do turno; se uma extensão que importa `@oh-my-tools/core` roda nos dois; divergências; **como Pi usa skill + CLI sem MCP** | **Reduzido**: o que importa é skill + `omt find --json` (já existe) e instalar a skill nos diretórios do Pi/oh-my-pi. A extensão de injeção é opt-in e candidata a F3 (o próprio MASTER já prevê cortar Pi/oh-my-pi do F2) |

### B.6 Riscos

1. **Cliente em era antiga ou nova** (R-11): se um cliente fixar 2026-07-28 e o servidor usar só `server.connect`, falha silenciosa; mitigado por `serveStdio`, mas o `createLinkedPair` só testa 2025. Mitigação: teste de processo real e S6 primeiro.
2. **Contaminação do stdout** por avisos, `console.log` em dependências ou banner do `tsx`/Node. Mitigação: teste de processo que valida cada linha como JSON-RPC; proibir `console.log` por lint no pacote `mcp`.
3. **Partida a frio no Windows** (Node + SQLite + modelo de 72 MB): `omt mcp` é longo, mas o hook (opt-in) e `omt find` pelo shell (Pi) sofrem. Medir; carregar o modelo de forma preguiçosa e só na primeira busca (o core já faz).
4. **Runtime `.ts` e empacotamento:** hoje os pacotes são `private`, exportam `src/*.ts`, `bin` aponta para `.ts`. Harnesses vão executar `node .../bin.ts`; exige Node >= 24.15 do usuário e depende de type stripping; pode quebrar em ambientes com Node menor. Decidir (F2 ou F3) compilar para `dist/` com `tsc` antes de `omt install` gravar caminhos.
5. **Churn de APIs dos harnesses (R-06):** formatos de config e hook mudam; Codex/OpenCode/Pi estão marcados como 🔎. Mitigação: adaptadores isolados, testes de contrato e `doctor`; não prometer hook onde S4 não confirmar.
6. **Escopo do F2 grande** (R-07): 7 ferramentas + preferências + 4 adaptadores + install. Cortes naturais pela Q-17: hooks e gating para depois do caminho padrão; `save_capability_insight` e `analyze_capability` reduzidos; Pi/oh-my-pi para F3.
7. **Segurança:** anotações e `save_capability_insight` são entradas do agente (e de conteúdo de terceiros): sanitizar, marcar proveniência, nunca criar preferência a partir de conteúdo de repositório (§18.1); escrita de config de harness e hooks muda arquivos do usuário: backup, manifesto, `--dry-run`, só escopo de usuário; `uninstall` precisa restaurar exato.
8. **Qualidade do silêncio:** o `find` lexical sem modelo tem silêncio 0,75 (< H-006); como o MCP é o caminho padrão, o usuário sem o modelo terá mais falsos positivos. Considerar mensagem de `doctor`/`init` incentivando instalar o modelo, e o campo `mode` no resultado (já existe: `lexical`/`hybrid`) exposto ao agente.
9. **Calibração em golden favorável** (F1-exit): preferências/re-rank mudam a ordem; rodar `omt eval` após cada mudança de ranking; sem dados novos, o SC-008 é o teste honesto.
10. **Inconsistências do MASTER a corrigir no planejamento:** §9.6 ainda cita `better-sqlite3`/`sqlite-vec` (ADR-003 decidiu `node:sqlite`); §9.6/§16.1 citam "SDK oficial" e `server/discover` sem nomear os pacotes v2; §14.5 exemplo `level = "contextual"`; §13.3 e Apêndice B ainda assumem proatividade padrão.
11. **Dependência nova no core?** Não: manter `core` sem SDK MCP e sem `commander` (ADR-011); o SDK só entra em `mcp`.
