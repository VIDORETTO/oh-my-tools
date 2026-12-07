# Project vision: oh-my-tools (codinome)

Fonte de verdade do produto: [`MASTER.md`](../../MASTER.md) v0.2. Este arquivo resume o que orienta o planejamento Hybrid; em caso de conflito, o MASTER.md vale até ser revisado.

## Problem and audience

Quem usa IA para desenvolver acumula ferramentas em vários lugares: um toolkit próprio, dezenas de repositórios, centenas de estrelas no GitHub. Na hora de uma tarefa, nem a pessoa nem o agente lembram o que já existe, e o agente reescreve do zero algo que o usuário já tem. Cada harness (Claude Code, Codex CLI, ChatGPT desktop, OpenCode, Pi, oh-my-pi) tem a própria memória, que não conversa com as outras.

- **Primeiro usuário (P1):** o autor, com 37 repositórios próprios, 148 estrelas e o toolkit `dev-toolkit` (dez/2026), usando vários harnesses.
- **Logo depois (P1b):** adotantes open source que instalam, apontam para o próprio ecossistema e modificam o código.
- **Futuro (P2, P3):** profissionais não técnicos via MCP remoto; equipes com catálogo compartilhado.

## Desired outcomes

1. Qualquer agente, em qualquer harness do MVP, descobre **no momento certo** capacidades que o usuário já tem, conhece ou guardou, e oferece reaproveitá-las sem atrapalhar.
2. O catálogo é **local, privado, portátil e do usuário**: um arquivo SQLite, preferências em TOML legível, nenhuma telemetria.
3. Funciona **sem custo obrigatório de LLM**: extração determinística, embeddings locais e o agente host como cérebro.
4. Outras pessoas instalam em minutos, configuram em linguagem simples e estendem por pontos de extensão estáveis.

## Non-goals

- Não é harness, agente nem orquestrador; não executa nem instala ferramentas.
- Não é marketplace, registry público, gerenciador de pacotes nem memória geral do usuário.
- Não clona em massa, não exige API key de LLM, não tem nuvem própria.

## Constraints

- TypeScript / Node.js LTS; Apache-2.0; público desde o F0 (ADR-002, ADR-014).
- Núcleo como biblioteca `@oh-my-tools/core`; CLI, MCP e adaptadores são camadas finas (ADR-011).
- Windows, macOS e Linux; instalação por `npx`, sem build nativo manual (NFR-08, NFR-12).
- Nada específico do autor no código: contas, toolkit, pastas e harnesses vêm de configuração (NFR-16).
- Configuração em linguagem simples, com padrão recomendado e sempre reversível (ADR-012).
- Conteúdo de terceiros é dado, nunca instrução (Princípio 9).

## Hypotheses and evidence

| ID | Hypothesis | Impact | Check | State |
| --- | --- | --- | --- | --- |
| H-001 | A sincronização incremental do GitHub cabe em poucas chamadas por dia e em menos de 30 s sem mudanças | Viabiliza frescor sem daemon nem webhook | Spike S1 na conta real; NFR-03 | pending |
| H-002 | Detectores determinísticos segmentam toolkits reais em capacidades com boa precisão, sem LLM | Define a unidade do índice | Spike S2 no `dev-toolkit` e em toolkits de terceiros | pending |
| H-003 | Busca híbrida local (BM25 + vetores multilíngues) atinge Recall@5 ≥ 0,75 com consultas PT e READMEs EN | Sem isso não há produto | Spike S3 e `omt eval` no golden set | pending |
| H-004 | Hooks, plugins e extensões injetam sugestões com p95 < 300 ms nos harnesses do MVP | Proatividade confiável | Spike S4 (effort do F2) | pending |
| H-005 | Só skill e instruções levam o agente a consultar espontaneamente com frequência útil | Proatividade onde não há hook | Spike S5 (effort do F2) | pending |
| H-006 | O gating mantém precisão de silêncio ≥ 0,90 sem perder Recall | Evita sugestões irritantes | Golden set com ~30% de casos `none` (F2) | pending |
| H-007 | Pessoas externas instalam e usam em menos de 10 minutos sem ajuda | Adoção open source | Beta externo no F3 | pending |

## Continue/stop criterion

- **Continuar** para o F2 se, ao fim do effort 001, Recall@5 ≥ 0,75 via CLI no golden set e a sincronização cumprir NFR-03/NFR-04.
- **Repensar** a recuperação (enriquecimento, anotações, outro modelo) se Recall@5 ficar entre 0,60 e 0,75.
- **Parar ou reposicionar** se Recall@5 < 0,60 mesmo com T2 e anotações, ou se o autor não usar o `omt find` no dia a dia durante duas semanas.

## First marco

**Catálogo real pesquisável pela CLI.** Com a conta do autor, `omt sync` monta o catálogo T1 (repositórios próprios e estrelas) e T2 (toolkit), e `omt find "gravar a tela e gerar GIF" --json` devolve capacidades com motivo, sem rede depois da sincronização e sem nenhum token de LLM. Demonstração: rodar `omt eval` no golden set v0 e mostrar Recall@5, MRR e tempo de sincronização. Corresponde ao effort `001-catalogo-local` (F0 + F1).
