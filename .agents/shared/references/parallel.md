# Subagentes em paralelo

O pedido do usuário define o escopo e o limite de agentes. “Use até três subagentes para implementar este marco” autoriza as rodadas desse marco. “Analise estes dois módulos em paralelo” autoriza leitura desses módulos. Uma pergunta sobre o recurso, uma recomendação no ticket ou a conclusão de uma rodada não amplia a autorização. Uma solicitação posterior para parar encerra novos despachos.

## Selecionar o trabalho

- Em investigação, planejamento ou revisão, distribua perguntas independentes com saída verificável. Para uma tarefa complexa indivisível, é possível distribuir investigações de leitura e manter a decisão e a alteração sob um único responsável.
- Para implementação com tickets, um único coordenador opera o esforço. Na entrada normal, use `next --write` para reconciliar os insumos. A fila de `next` pode conter dependências futuras. Selecione os candidatos da rodada com o comando abaixo. Ajuste o limite ao pedido e às vagas efetivamente disponíveis no harness. Quando o pedido se limitar a um marco ou subconjunto do esforço, passe todos os IDs desse escopo usando `--ticket TK-001 --ticket TK-004`. Sem esse filtro o comando consulta o esforço inteiro.

```text
python .hybrid/hybrid.py parallel --project . --effort <id> --max-workers 3 --json
```

O comando é uma consulta. `workers` lista tickets prontos, com predecessores concluídos e áreas de escrita e recursos declarados compatíveis entre si e com os tickets em andamento. `deferred` informa o motivo dos adiamentos. Em caso de insumos desatualizados ou erros de prontidão, reconcilie-os antes de despachar. Confira também contratos usados por outros tickets, alterações locais do usuário e recursos de execução, como bancos, portas e arquivos gerados. Quando descobrir uma dependência, serialize as entregas e atualize o planejamento. Se só houver um ticket elegível, prossiga com um executor.

## Despachar no harness

1. Use a ferramenta nativa de subagentes do harness para **iniciar todos os trabalhos independentes da rodada antes de aguardar o primeiro resultado**. Quando o harness só oferecer execução sequencial, informe a limitação e prossiga em sequência. A consulta Python apenas seleciona os tickets.
2. Antes de cada despacho, o coordenador marca o ticket específico `in_progress` com `ticket update`. Envie ao executor o ID e conteúdo ou caminho acessível do ticket, a revisão do contrato, o diretório de trabalho, decisões relevantes, áreas permitidas, aceites, comando de validação e entrega esperada. Aplique o modelo e o esforço recomendados quando disponíveis. Um executor com contexto novo precisa conseguir localizar todos os insumos, inclusive alterações locais ainda não versionadas.
3. O executor altera somente suas áreas e roda testes focalizados em ambiente compatível. Quando houver efeitos fora dessas áreas, isole o ambiente ou serialize o trabalho. Entregue diff ou caminhos, comandos, resultados e bloqueios. O coordenador é o único responsável por `next`, tickets, checkpoint, evidências, projeções e novos despachos. Workers não iniciam outros workers.
4. Aguarde os resultados e integre as alterações individualmente. Confira os caminhos de cada diff e preserve o trabalho local. No checkout integrado, execute `evidence run` para cada ticket, com seus aceites e caminhos, em sequência. Faça a revisão do marco antes de fechar tickets. Recalcule os candidatos para a próxima rodada autorizada.
5. Se um executor falhar ou a sessão for interrompida, preserve o progresso. Ao retomar, confira o status do executor, os arquivos e o checkpoint antes de redistribuir. Um ticket `in_progress` continua reservado. Se o agente não chegou a iniciar e não há trabalho parcial, o coordenador pode devolvê-lo a `ready`. Relate conclusões, falhas e pendências por ticket.
