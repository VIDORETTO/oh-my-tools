---
schema: hybrid/ticket
schema_version: 1.0
id: TK-013
effort: 001-catalogo-local
type: delivery
status: done
ticket_revision: 16
requires: ["TK-003", "TK-006", "TK-009"]
requirement_refs: ["FR-004", "FR-007"]
acceptance_refs: ["AC-001", "AC-003", "AC-004", "AC-005", "AC-006"]
spec_revision: 2
plan_revision: 2
owned_areas: ["packages/cli/src/commands/init.ts", "packages/cli/src/commands/config.ts", "packages/cli/src/prompter.ts", "packages/core/src/config/sources.ts", "packages/cli/test/init.test.ts", "packages/cli/test/config.test.ts"]
verification_status: passed
review_status: passed
recommendation: {"model_pair": "Terra/Sonnet", "reasoning_effort": "medium", "execution_mode": "direct", "reason": "Fluxo interativo com Prompter testável, reversibilidade de fontes e reaproveitamento das credenciais; a qualidade do texto em linguagem leiga pede atenção."}
last_update: Re-verified after FD-024 (omt config search) helper extraction; reviewed by coordinator.
---
















# TK-013 — Setup e configuração em linguagem simples

## Objetivo e limites

Entrega `omt init` (credencial, fontes, toolkit(s), política de forks, primeira sincronização) e `omt config` (ver e mudar escolhas), com perguntas em linguagem leiga, padrão recomendado, só fontes com adaptador existente, e tudo reversível. Desligar uma fonte oculta seus dados no `find` sem apagar. Rodar `init` de novo é idempotente.

Não inclui: preferências e proatividade (F2), configuração por conversa (F2), consentimento do download do modelo (TK-016 acrescenta essa pergunta).

## Leitura em ordem

1. `specs/001-catalogo-local/spec.md` → US-001, AC-001, AC-003 a AC-006, FR-004, FR-007, decisões "Fonte desligada" e "Credencial do `gh`".
2. `MASTER.md` → §5.2 J1 (diálogo de onboarding) e ADR-012.
3. `packages/source-github/src/credentials` (TK-003), `packages/core/src/index/search.ts` (TK-006), `packages/core/src/config/config.ts` (TK-001) e o campo `toolkits` (TK-009).

## Exemplos de aceite

- **AC-001 (fluxo)**: `Prompter` roteirizado aceitando padrões + `gh` falso com escopo `repo` → o texto mostrado inclui "só faz leituras" e o aviso de escopo; nenhum token em config, saída ou log.
- **AC-003**: perguntas de fontes listam "Meus repositórios no GitHub" e "Repositórios que marquei com estrela", ambos marcados; não listam pastas locais nem catálogos (sem adaptador); a config gravada é TOML legível.
- **AC-004**: `omt config sources --disable starred` → `find` sem itens `starred`; `--enable starred` → voltam sem nova sincronização completa; `index.db` mantém as linhas.
- **AC-005**: init respondendo "não tenho toolkit" → sync e find funcionam; nenhuma mensagem de erro sobre toolkit.
- **AC-006**: segundo `omt init` → escolhas atuais aparecem como padrão; nenhuma fonte duplicada na config.
- Não interativo: `omt init --yes` usa os padrões recomendados (para CI e scripts).

## Validação

`npx vitest run packages/cli/test/init.test.ts packages/cli/test/config.test.ts`, na raiz. Esperado: todos passando. Manual no Windows do autor: `omt init` real até a primeira sincronização, registrado com `evidence add --executed`.

## Decisões já resolvidas

- `@clack/prompts` 1.9.0 atrás da Interface `Prompter`; testes usam o roteirizado.
- Mensagens da CLI em inglês por padrão (Q-12); os exemplos acima descrevem o sentido, não o texto final. Liberdade local: redação, desde que leiga e com o padrão visível.
- Mapa de alterações: registrar `init` e `config` em `packages/cli/src/commands/registry.ts`; filtro de fontes ocultas ligado em `packages/core/src/catalog.ts`.
