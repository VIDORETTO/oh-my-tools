# TODO gerado

<!-- GENERATED: hybrid tickets are the canonical source. Edit the ticket, then render again. -->

## [ ] TK-001 — TK-001 — Prefactor: auditoria, resolvedor de projeto e formatador compartilhado
Status: `ready` | Bloqueado por: nenhum

Execução recomendada — Terra/Sonnet · medium · direct — Três módulos pequenos e puros com contrato fechado no plano; o cuidado é manter a saída do omt find idêntica ao F1.

- [ ] executar a sequência canônica do ticket

## [ ] TK-002 — TK-002 — Servidor MCP: S6, find_capabilities, get_capability, recursos, prompts e omt mcp
Status: `ready` | Bloqueado por: TK-001

Execução recomendada — Terra/Sonnet · medium · direct — Integração com SDK v2 recém-lançado e duas eras do protocolo; exige verificar o .d.ts instalado e um teste de processo real, mas o contrato das ferramentas está fechado.

- [ ] executar a sequência canônica do ticket

## [ ] TK-003 — TK-003 — Preferências, re-ranking e omt prefs
Status: `ready` | Bloqueado por: TK-001

Execução recomendada — Terra/Sonnet · medium · direct — Muitas regras interagindo (tipos, escopos, precedência, conflitos, filtros e boost) com exemplos literais na spec; o risco é mudar o ranking sem preferências.

- [ ] executar a sequência canônica do ticket

## [ ] TK-004 — TK-004 — Anotações de intenção, eventos e omt note
Status: `ready` | Bloqueado por: TK-001

Execução recomendada — Terra/Sonnet · medium · direct — Migração que recria a view do FTS e os gatilhos, mais o texto vetorial; exige cuidado com o catalog_version do ADR-015, mas o comportamento tem exemplos literais.

- [ ] executar a sequência canônica do ticket

## [ ] TK-005 — TK-005 — Framework de adaptadores, skill universal, adaptador Claude Code e omt install/uninstall
Status: `ready` | Bloqueado por: TK-001

Execução recomendada — Terra/Sonnet · medium · direct — Escrita em arquivos do usuário com reversibilidade byte a byte e um caminho via CLI do claude; padrões de seams definidos no plano, com R1 detalhando o formato.

- [ ] executar a sequência canônica do ticket

## [ ] TK-006 — TK-006 — MCP: manage_preferences, record_feedback, catalog_status, eventos suggested e sync preguiçosa
Status: `ready` | Bloqueado por: TK-002, TK-003, TK-004

Execução recomendada — Terra/Sonnet · medium · direct — Liga módulos já prontos às 3 ferramentas restantes; a parte delicada é a sync em segundo plano sem bloquear o handshake e sem tocar o stdout.

- [ ] executar a sequência canônica do ticket

## [ ] TK-007 — TK-007 — Adaptadores codex, opencode, pi e oh-my-pi
Status: `ready` | Bloqueado por: TK-005

Execução recomendada — Terra/Sonnet · medium · direct — Quatro adaptadores no mesmo molde do claude-code, cada um com formato de configuração diferente (TOML com bloco, JSONC V2 do OpenCode, mcp.json do Pi/oh-my-pi) e fixtures capturadas das versões instaladas.

- [ ] executar a sequência canônica do ticket

## [ ] TK-008 — TK-008 — omt doctor
Status: `ready` | Bloqueado por: TK-002, TK-005

Execução recomendada — Terra/Sonnet · medium · direct — Agrega verificações já disponíveis (status, auth, modelo, adaptadores.verify, handshake real) em linguagem simples; comportamento direto.

- [ ] executar a sequência canônica do ticket

## [ ] TK-009 — TK-009 — Modo proativo opcional: hook do Claude Code com gating
Status: `ready` | Bloqueado por: TK-005, TK-006

Execução recomendada — Terra/Sonnet · medium · direct — Latência e fail-open com processo real no Windows, gating com cooldown e texto injetado sem tom imperativo (R1); é a fatia cortável do F2.

- [ ] executar a sequência canônica do ticket

## [ ] TK-010 — TK-010 — Verificação nos harnesses reais e saída do F2
Status: `ready` | Bloqueado por: TK-006, TK-007, TK-008

Execução recomendada — Terra/Sonnet · medium · new_session — Execução real autorizada nos 5 harnesses da máquina do autor e avaliação independente dos critérios de sucesso; contexto novo evita viés de quem implementou.

- [ ] executar a sequência canônica do ticket
