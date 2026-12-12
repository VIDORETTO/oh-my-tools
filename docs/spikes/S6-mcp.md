# S6: servidor MCP (SDK v2, eras do protocolo, instructions)

Data: 2026-12-10. Ticket TK-002 (effort 002-mvp-integrado). Medido neste checkout (Windows, Node 24, `omt mcp` via `node packages/cli/src/bin.ts mcp`).

## Resultado

| Pergunta | Resposta | Evidência |
|---|---|---|
| SDK | `@modelcontextprotocol/server` **2.5.0** (exato) no pacote `@oh-my-tools/mcp`; `@modelcontextprotocol/client` 2.5.0 só como devDependency (testes). Zod 4.6.7 compartilhado com o core: `FindResultSchema` do core é o `outputSchema` direto. | `packages/mcp/package.json`, `npm ls` |
| Onde ficam as `instructions` | Segundo argumento do construtor: `new McpServer(info, { instructions })` (`ServerOptions.instructions`, `server/dist/mcp-*.d.mts`). O SDK as devolve no resultado de `initialize` (era 2025) e no `server/discover` (era 2026-07-28). O cliente as lê com `client.getInstructions()`. | `packages/cli/test/mcp-process.test.ts` (2025 por linha crua e 2026 via `versionNegotiation: auto`) |
| Servir as duas eras | `serveStdio(factory)` de `@modelcontextprotocol/server/stdio` (padrão `legacy: 'serve'`): uma fábrica, uma instância por conexão, era decidida na abertura. `new McpServer + StdioServerTransport` serviria só a 2025. | processo real: `getProtocolEra()` = `modern` (cliente `auto`) e `legacy` (cliente padrão) |
| Teste em processo | `InMemoryTransport.createLinkedPair()` de `@modelcontextprotocol/client`, só era 2025. A era 2026 e a pureza de stdout exigem processo real (`StdioClientTransport` de `@modelcontextprotocol/client/stdio`; `versionNegotiation: { mode: 'auto' }` faz a sonda `server/discover` em um processo irmão e depois sobe o processo da sessão). | `packages/mcp/test/*.test.ts`, `packages/cli/test/mcp-process.test.ts` |
| `.ts` direto como `command` | Aceitável: primeira resposta ao `initialize` em **~290-300 ms** (3 execuções, catálogo vazio, frio de processo). Com sonda `auto` do cliente moderno o custo de conexão dobra a partida (dois processos). `ExperimentalWarning` do `node:sqlite` sai em stderr, nunca em stdout. | script de medição ad hoc |
| Stdout só com protocolo (OT-001) | Cada linha de stdout é JSON-RPC (`jsonrpc: "2.0"`) no teste de processo; o comando `mcp` não escreve nada em `io.stdout`; o `onerror` vai para stderr. | `mcp-process.test.ts` |
| Orçamento de definições | 2 ferramentas ocupam bem menos de 1.500 tokens (`estimateTokens` do JSON de `tools/list`); teste parametrizado por `EXPECTED_TOOLS` para o TK-006 completar as 5. | `packages/mcp/test/surface.test.ts` |

Detalhes de API confirmados no `.d.ts` instalado: `registerTool`/`registerResource`/`registerPrompt` (os dois primeiros com `inputSchema` como `z.object`); `registerResource` exige o objeto de metadados; `ResourceTemplate` exige `{ list: undefined }`; uma variável `{id}` de URI não casa `/` nem `#`, então o id da capacidade (`gh:owner/repo#path`) vai com `encodeURIComponent` no URI. Erro de negócio da ferramenta: `isError: true` com `structuredContent: { error: { code, message, hint?, suggestions? } }` (não validado contra `outputSchema`).

## Matriz de clientes (era do protocolo)

Verificado sem configurar nenhum harness: `<harness> --version`, leitura da documentação instalada e busca de strings nos binários. A busca de strings prova suporte, não o padrão em uso; a era realmente negociada por cada cliente contra o `omt mcp` só se confirma com o harness configurado (TK-005/TK-007, `omt doctor`).

| Harness | Versão | Era | Base |
|---|---|---|---|
| Claude Code | 2.1.345 | Capaz de 2026-07-28 (cliente do SDK v2 embutido: strings de `server/discover`, "Version negotiation failed", envelope `_meta` da revisão 2026-07-28); cai em `initialize` quando a sonda não é respondida. Padrão não verificado. | strings do binário |
| Codex CLI (e ChatGPT desktop via Codex) | codex-cli 0.172.0 | Capaz das duas (strings `server/discover`, `2026-07-28` e `2025-11-25` no binário). Padrão não verificado. ChatGPT desktop não tem binário local: sem verificação direta. | strings do binário |
| OpenCode | v2.4.2 | Capaz das duas (mesmas strings). Padrão não verificado. | strings do binário |
| Pi | 1.7.0 | Documentação cita a revisão 2025-11-25 (`docs/mcp.md`); sem sinal de 2026. Tratar como era 2025. | docs instaladas |
| oh-my-pi | omp 18.3.0 | Código-fonte usa `2025-11-25` (`src/mcp/types.ts`, `client.ts`) com `protocolVersion` fixo; sem `server/discover`. Era 2025. | fonte instalada |

Consequência: o servidor dual-era (`serveStdio`) é necessário e suficiente; nenhum dos 5 exige uma era específica. As `instructions` chegam pelos dois caminhos, mas o cliente pode ignorá-las (R2): a skill (TK-005) continua sendo o reforço.

## Pendências para os tickets seguintes

- Confirmar a era negociada e a exibição das `instructions` por harness real (TK-005/TK-007, `omt doctor`).
- O prompt `omt-prefs` cita `manage_preferences`, ferramenta que o TK-006 registra.
