---
schema: hybrid/plan
schema_version: "1.0"
effort_id: 002-mvp-integrado
revision: 1
spec_revision: 1
status: ready
---

# Plan: MVP integrado: MCP, skill e adaptadores

## Summary

Três camadas finas novas sobre o núcleo do F1 (ADR-011): um pacote `@oh-my-tools/mcp` (servidor stdio com 5 ferramentas, recursos, prompts e instruções), um pacote `@oh-my-tools/harness` (interface `HarnessAdapter`, edição segura de configuração, manifesto, skill e um adaptador por harness) e novos comandos da CLI (`mcp`, `install`, `uninstall`, `doctor`, `prefs`, `note`, `hook`). No núcleo entram módulos puros: preferências e re-ranking, anotações e eventos (migração 008), auditoria, resolvedor de projeto e o formatador compartilhado de resultados. O caminho padrão é sob demanda (Q-17); o hook proativo do Claude Code é a última fatia e pode ser cortada sem afetar o resto.

## Technical context

- Language/runtime: TypeScript executado direto pelo Node ≥ 24.15 (type stripping), npm workspaces; observado no F1.
- Dependencies (novas, versões exatas): `@modelcontextprotocol/server` 2.5.0 e `@modelcontextprotocol/client` 2.5.0 (dev, testes) — R4 §A.1, npm 2026-12-08; `jsonc-parser` (versão atual exata, a fixar no TK-005) para JSONC do OpenCode/Pi. Reaproveita `zod` 4.6.7 e `smol-toml` 1.9.1 já no núcleo.
- Storage/data: `node:sqlite` (ADR-003), migrações 001–007; nova 008. Arquivos TOML em `<data_dir>`; `logs/audit.jsonl`.
- Test command: `npx vitest run <arquivos>` e `npm run check` (observado e executado no F1).
- Target/platform: Windows 11 e Linux (CI), harnesses observados na máquina do autor: Claude Code 2.1.345, Codex CLI 0.172.0, OpenCode v2.4.2, Pi 1.7.0, oh-my-pi 18.3.0.

## Consumed contract

- Spec: `spec.md`, revision 1.
- Requirements: FR-001..FR-019. Acceptance: AC-001..AC-027. Success: SC-001..SC-004 (entrega), SC-005..SC-006 (pós-entrega).

## Modules, interfaces, consumers, and seams

| Módulo | Interface (prevista) | Consumidores | Seam de teste |
|---|---|---|---|
| `core/src/audit/audit.ts` (novo) | `appendAudit(dataDir, { action, summary, details? })`, redige tokens | sync (existente), prefs, install | arquivo temporário; regex de segredos |
| `core/src/project.ts` (novo) | `resolveProject(cwd): { id, root } \| null` (raiz git, remoto normalizado) | prefs, eventos, MCP, hook | repositório git temporário |
| `core/src/recommend/format.ts` (novo, extraído de `cli/src/commands/find.ts`) | `formatFindText(result)`, `formatCompact(result, { maxTokens })`, `estimateTokens(text)` | CLI find, MCP, hook | literais; paridade com a saída atual do CLI |
| `core/src/preferences/*` (novo) | `PreferenceSchema` (zod), `createPreferenceStore({ dataDir, project?, session? })` com `list/add/remove/explain`, `resolveEffective()` | catalog.find, MCP, CLI prefs | TOML em diretório temporário |
| `core/src/recommend/rerank.ts` (novo) | `applyPreferences(items, effective, ctx): FindItem[]` (filtros rígidos + boost limitado + linhas de `why`) | `catalog.find` | catálogo fictício do F1 |
| `core/src/feedback/*` (novo) + migração 008 | `addNote(id, text)`, `listNotes`, `recordEvent({ type, capabilityId, project?, harness?, reason? })`, `listEvents` | CLI note, MCP record_feedback/find, hook (cooldown) | banco temporário |
| índice (`lexical.ts`, `why.ts`, `vector.ts`, migração 008) | anotações entram como campo `notes` do FTS e no texto vetorial; `why` cita "your note" | find | testes do F1 + novos |
| `packages/mcp` (novo) | `createOmtServer(deps)`, `serve(deps)`; `deps = { catalog, preferences, feedback, audit, clock, startSync }` | `omt mcp` | cliente em processo + processo real |
| `packages/harness` (novo) | `HarnessAdapter { id, detect, plan, apply, remove, verify }`; `ConfigEditor` (json, jsonc, toml-managed-block); `InstallManifest`; skill em `assets/skill/SKILL.md` | `omt install/uninstall/doctor` | home falso + `exec` falso (nunca toca a home real nos testes) |
| `cli/src/commands/{mcp,install,uninstall,doctor,prefs,note}.ts` (novos) | comandos commander como os do F1 | usuário | `run()` com env injetado |
| `cli/src/hook.ts` (novo, entrada mínima) | `decide(input, deps)` puro + `main(stdin, stdout)` | hook do Claude Code | JSON gravado + processo real |

## Chosen approach and alternatives

- **SDK MCP v2 com `serveStdio`** atende as eras 2025 (`initialize`) e 2026 (`server/discover`). Alternativa rejeitada: SDK v1 `@modelcontextprotocol/sdk` 1.32 (não serve a era 2026). O TK-002 verifica no `.d.ts` instalado onde fica `instructions` e registra em `docs/spikes/S6-mcp.md`.
- **5 ferramentas** (D-002). Esquemas de entrada/saída em zod, reaproveitando `FindResultSchema`.
- **Preferências em TOML** (legível, editável à mão, como `config.toml`); escopo de sessão só em memória do processo `omt mcp`. Alternativa rejeitada: tabela SQLite (menos legível, contradiz §14.5).
- **Re-ranking depois da busca** do F1 (`applyPreferences` sobre os candidatos), sem mexer nos pisos calibrados; sem preferências, a saída é idêntica (SC-003).
- **Anotações no índice** via campo novo do FTS e texto vetorial; a migração 008 recria a view `capability_search` e os gatilhos; uma anotação incrementa `catalog_version` (ADR-015) para reembed.
- **Instalação**: Claude Code via `claude mcp add-json --scope user` / `claude mcp remove` quando o `claude` existe (o `~/.claude.json` é estado vivo do Claude Code, R1), com fallback de leitura-modificação-escrita protegida; Codex via bloco TOML delimitado por marcadores em `~/.codex/config.toml` (preserva comentários, R2); OpenCode V2 e Pi/oh-my-pi via `jsonc-parser` editando só as chaves do oh-my-tools (R3). O comando gravado é `node <caminho absoluto>/packages/cli/src/bin.ts mcp` (evita shims `.cmd` e `npx`, R1/R2). Skill em `~/.claude/skills/omt/` (Claude Code) e `~/.agents/skills/omt/` (Codex, OpenCode, Pi); oh-my-pi conforme verificação no TK-007.
- **Manifesto** em `<data_dir>/install-manifest.json` com, por harness, os arquivos tocados, hash antes/depois e backup; o `uninstall` restaura o backup se o hash atual é o "depois"; senão remove só as entradas do oh-my-tools e avisa (AC-020).
- **Hook** é uma entrada separada e mínima (`node …/cli/src/hook.ts`), sem commander/clack, com tempo-limite interno de 1 s e saída vazia em qualquer falha.
- Alternativa rejeitada: plugin do Claude Code no F2 (namespacing, hospedagem, hooks sem toggle; R1).

## Data, compatibility, and external dependencies

- Migração 008 (`008_feedback.sql`): tabelas `notes (repo_node_id, path, text, flags, created_at, updated_at)` e `events (id, type, repo_node_id, path, project, harness, reason, created_at)`; view `capability_search` recriada com o campo `notes`; gatilhos de `notes` atualizam o FTS e `catalog_version`. Expand-only; F1 continua compatível.
- `preferences.toml` (`version = 1`, `[[preference]]` com `id`, `type`, `target`, `scope`, `value`, `created_at`, `source`).
- Sync preguiçosa: `omt mcp` agenda `catalog.sync()` no próximo tick se `lastSync` > 24 h; erro vira log no stderr e no audit, nunca no stdout.
- Concorrência: vários `omt mcp` simultâneos; escrita de TOML atômica (temp + rename); lock de sync do F1.

## Verification strategy

| AC | Teste e oráculo | Comando |
|---|---|---|
| AC-001..003, AC-005 | cliente MCP em processo (`@modelcontextprotocol/client`) sobre o catálogo fictício do F1; oráculo: literais da spec e paridade com `omt show --json` | `npx vitest run packages/mcp/test` |
| AC-004 | processo real `node bin.ts mcp`: cada linha do stdout é JSON-RPC; contagem de tokens das definições (estimador simples ~4 chars/token, documentado) | `npx vitest run packages/cli/test/mcp-process.test.ts` |
| AC-006..011 | store + rerank no catálogo fictício; CLI `omt prefs` via `run()` | `npx vitest run packages/core/test/preferences.test.ts packages/core/test/rerank.test.ts packages/cli/test/prefs.test.ts` |
| AC-010 (MCP), AC-013 (suggested), AC-015..017 | cliente MCP em processo | `npx vitest run packages/mcp/test` |
| AC-012..014 | notas/eventos no catálogo fictício; sanitização com fixture hostil do F1 | `npx vitest run packages/core/test/feedback.test.ts packages/cli/test/note.test.ts` |
| AC-018 | linhas do audit após cada ação; regex de token | nos testes de cada produtor |
| AC-019..023 | contrato por harness em home falso, com arquivos reais capturados das versões observadas (fixtures) | `npx vitest run packages/harness/test` |
| AC-024 | doctor com home falso e processo real do servidor | `npx vitest run packages/cli/test/doctor.test.ts` |
| AC-025..027 | `decide()` puro + processo real com JSON gravado; latência p95 medida | `npx vitest run packages/cli/test/hook.test.ts` |
| SC-002, SC-004 | roteiro manual nos 5 harnesses reais (autorizado pelo autor) | TK-010 |
| SC-003 | `npm run eval:local` | TK-003 e TK-010 |

## Change map

| Path | Existing/new | Symbol or section | Purpose | Reference revision |
| --- | --- | --- | --- | --- |
| packages/core/src/audit/audit.ts | new | appendAudit | FR-012 | a2d4bf3 |
| packages/core/src/project.ts | new | resolveProject | escopo de projeto | a2d4bf3 |
| packages/core/src/recommend/format.ts | new | formatFindText, formatCompact | saída única CLI/MCP/hook | a2d4bf3 |
| packages/cli/src/commands/find.ts | existing | formatação | passa a usar format.ts | a2d4bf3 |
| packages/core/src/sync/engine.ts | existing | fim da sync | grava audit | a2d4bf3 |
| packages/core/src/preferences/ | new | schema, store, precedence, explain | FR-007, FR-009 | a2d4bf3 |
| packages/core/src/recommend/rerank.ts | new | applyPreferences | FR-008 | a2d4bf3 |
| packages/core/src/catalog.ts | existing | find(options) | aceita preferências e projeto | a2d4bf3 |
| packages/core/src/feedback/ | new | notes, events | FR-010, FR-011 | a2d4bf3 |
| packages/core/src/store/migrations/008_feedback.sql | new | notes, events, view | FR-010, FR-011 | a2d4bf3 |
| packages/core/src/index/{lexical,why,vector}.ts | existing | campo notes | FR-010 | a2d4bf3 |
| packages/mcp/ | new | createOmtServer, serve | FR-001..006, FR-013, FR-014 | a2d4bf3 |
| packages/harness/ | new | HarnessAdapter, editors, manifest, adapters, assets/skill | FR-015, FR-016 | a2d4bf3 |
| packages/cli/src/commands/{mcp,install,uninstall,doctor,prefs,note}.ts | new | comandos | FR-009, FR-016, FR-017 | a2d4bf3 |
| packages/cli/src/hook.ts | new | decide, main | FR-018 | a2d4bf3 |
| packages/cli/src/commands/registry.ts | existing | registro | ponto de composição compartilhado | a2d4bf3 |

## Derived technical obligations

- **OT-001** → FR-004, AC-004: nenhum `console.log` nem escrita em `process.stdout` no pacote `mcp` e no caminho de `omt mcp`; teste de processo valida cada linha.
- **OT-002** → FR-002: teste que mede o tamanho das definições das ferramentas e falha acima de 1.500 tokens (estimador documentado).
- **OT-003** → SC-003: sem preferências, `catalog.find` devolve exatamente o mesmo resultado do F1 (teste de igualdade no catálogo fictício + `eval:local`).
- **OT-004** → FR-016, AC-019/020: nenhum teste toca a home real; adaptadores recebem `home`, `fs` e `exec` injetados.
- **OT-005** → FR-019: todo texto vindo do agente passa por `sanitize()` do F1 antes de gravar.
- **OT-006** → D-004: o comando gravado nos harnesses usa `process.execPath` e o caminho absoluto do `bin.ts` deste checkout; `doctor` verifica que o caminho existe.
- **OT-007** → compartilhados: `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts`, `package.json`/`package-lock.json` são pontos de composição; cada ticket faz só acréscimos pequenos (uma linha de registro/exportação) e relê o arquivo antes de editar.

## Risks and gates

- Era do protocolo por cliente (R4 B.6-1): o TK-002 registra a matriz cliente × era com os 5 harnesses; se algum falhar, o adaptador dele volta ao planejamento.
- Formatos de configuração mudam (R-06): fixtures por versão observada; `doctor` detecta.
- Escrita em arquivos do usuário: backup + manifesto + `--dry-run`; execução real só no TK-010, autorizada.
- `find` lexical (sem modelo) tem silêncio 0,75 (FD-021): o MCP expõe o `mode`, e `doctor` recomenda baixar o modelo.
- Escopo grande (R-07): corte previsto é o TK-009 (proativo), sem afetar o caminho padrão.
- G2: spec revision 1 aceita; módulos e seams acima; primeiro milestone = TK-001 (prefactor), depois TK-002..TK-005 em paralelo.
