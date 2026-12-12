---
schema: hybrid/ticket
schema_version: 1.0
id: TK-005
effort: 002-mvp-integrado
type: delivery
status: done
ticket_revision: 8
requires: ["TK-001"]
requirement_refs: ["FR-015", "FR-016"]
acceptance_refs: ["AC-019", "AC-020", "AC-021", "AC-022", "AC-023"]
spec_revision: 1
plan_revision: 1
owned_areas: ["packages/harness", "packages/cli/src/commands/install.ts", "packages/cli/src/commands/uninstall.ts", "packages/cli/test/install.test.ts"]
shared_resources: ["cli-registry", "npm-lock"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Escrita em arquivos do usuário com reversibilidade byte a byte e um caminho via CLI do claude; padrões de seams definidos no plano, com R1 detalhando o formato."}
last_update: Regression re-run after later F2 tickets; changed shared code reviewed by the coordinator.
---








# TK-005 — Framework de adaptadores, skill universal, adaptador Claude Code e omt install/uninstall

## Objetivo e limites

Cria `@oh-my-tools/harness`: interface `HarnessAdapter` (`detect/plan/apply/remove/verify`), editores de configuração (JSON, JSONC com `jsonc-parser`, bloco TOML delimitado por marcadores), manifesto `<data_dir>/install-manifest.json` com hash antes/depois e backup, tudo com `home`, `fs` e `exec` injetados. Escreve a skill universal em inglês (`assets/skill/SKILL.md`, sob demanda, Q-17; a partir do Apêndice B do MASTER revisto pela R1/R2/R3). Implementa o adaptador `claude-code` (MCP via `claude mcp add-json --scope user`/`remove` com fallback seguro; skill em `~/.claude/skills/omt/`) e os comandos `omt install <harness>|--all [--dry-run] [--force]` e `omt uninstall <harness>|--all`, com auditoria.

Não inclui: adaptadores `codex`, `opencode`, `pi`, `oh-my-pi` (TK-007); hook proativo (`--proactive`, TK-009); execução contra a home real (TK-010).

## Leitura em ordem

1. `specs/002-mvp-integrado/spec.md` → US-005, AC-019..AC-023, FR-015, FR-016, D-005.
2. `specs/002-mvp-integrado/research/R1-claude-code.md` (inteiro) e `R4` §B.3 (seams do adaptador).
3. `MASTER.md` → Apêndice B (rascunho da skill) e §16.4.
4. `packages/cli/src/commands/config.ts` e `prompter.ts` → padrão de comando e mensagens.

## Exemplos de aceite

- **AC-019**: home falso com `~/.claude.json` contendo um servidor do usuário + `exec` falso do `claude` → `omt install claude-code` chama `claude mcp add-json --scope user omt {command: <node>, args: [<abs>/packages/cli/src/bin.ts, "mcp"]}`, cria a skill, guarda backup e manifesto; sem o `claude` no PATH, o fallback edita o JSON preservando o servidor do usuário.
- **AC-020**: install 2x → nada muda; uninstall → arquivos com o hash anterior; arquivo editado depois → só a entrada omt sai e o usuário é avisado.
- **AC-021**: `--dry-run` lista as mudanças e não escreve (checar mtime/hash).
- **AC-022**: harness ausente → mensagem simples, código ≠ 0, nenhum arquivo criado; `--all` instala nos presentes e lista os ausentes.
- **AC-023**: servidor `omt` preexistente não registrado no manifesto → recusa sem `--force`.
- Skill: frontmatter `name: omt` e `description` ≤ 1.024 caracteres com gatilhos sob pedido ("do I have a tool for…", "what tools do I already have…"); corpo instrui MCP primeiro e `omt find --json` como alternativa, responder no idioma do usuário, nunca sugerir sem pedido.

## Validação

`npx vitest run packages/harness/test packages/cli/test/install.test.ts` e `npm run typecheck`, na raiz.

## Decisões já resolvidas

- Q-17: sob demanda por padrão; nada proativo sem opt-in. Pontos de composição compartilhados (OT-007): acréscimos de uma linha em `packages/cli/src/commands/registry.ts`, `packages/core/src/index.ts` e `package.json`, relendo o arquivo antes de editar.
