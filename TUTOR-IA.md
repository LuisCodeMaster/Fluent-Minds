# Oliver · Estudo para o professor virtual

**Recomendação:** testar um tutor de texto na nuvem com um grupo pequeno, mantendo o modo local opcional. A conta da escola não precisa deixar um computador ligado em nenhuma das opções. Esta análise não ativa consumo pago.

## O que a Fluent Minds já oferece

Em **Área do aluno → Tutor Oliver**, o aluno pode pedir conversa em inglês, revisão de redação, explicação de erros, plano semanal e dicas de pronúncia por escrito. O site monta o contexto com a próxima lição, as revisões de vocabulário e a quantidade de erros. A opção “Ouvir” usa a voz do navegador. O tutor não avalia o áudio da fala.

O código em `learn.js` usa WebLLM e Qwen2.5-1.5B-Instruct. O primeiro download é estimado em 1,2 GB. A biblioteca instalada indica cerca de 1,6 a 1,9 GB de memória gráfica para as duas variantes. Exige WebGPU compatível e recursos disponíveis no aparelho do aluno. Não há tarifa por mensagem. A análise foi feita no código e no catálogo da biblioteca; não foi medido o desempenho em aparelhos reais.

## Piloto na nuvem

1. Oferecer os mesmos modos em texto, sem baixar o modelo no celular. Priorizar conversas por nível e correções breves em português com exemplos em inglês.
2. Criar uma rota autenticada no servidor para chamar a API. Guardar a chave apenas no ambiente privado do serviço. Não fazer a chamada paga dentro do ciclo de repetição de gravações de `processRequest`: uma disputa entre gravações poderia duplicar a cobrança.
3. Enviar apenas o texto necessário, o nível e poucas mensagens recentes. Explicar o processamento externo antes do uso, atualizar a política de privacidade e orientar os alunos a omitir informações pessoais. Usar `store: false`. A API da OpenAI não usa os dados para treinamento por padrão; registros de monitoramento podem ser retidos por até 30 dias, com exceções.
4. Começar com cinco alunos, dez perguntas por aluno por dia, limite de tamanho das respostas e teto mensal aplicado pelo servidor. Registrar contagens e consumo, sem copiar conversas para o painel. Se atingir o limite, oferecer os exercícios e o modo local.
5. Avaliar correções com o Luis antes de ampliar. Exemplos: “She go to school” deve virar “She goes to school”; “I’m looking forward to meeting you” já está correto; um iniciante deve receber perguntas curtas. Verificar também se o tutor evita alegar que ouviu a pronúncia quando recebeu somente texto.

## Estimativa de custo, não uma contratação

Exemplo com **GPT-5.4 mini**, texto, sem ferramentas, sem desconto por cache. Preço consultado: US$ 0,75 por milhão de tokens de entrada e US$ 4,50 por milhão de saída. Supondo 1.000 tokens de entrada por interação, incluindo instruções e histórico, e 250 de saída:

| Volume | Estimativa |
| --- | ---: |
| 1.000 respostas | US$ 1,88 |
| 5 alunos × 10 respostas × 30 dias | US$ 2,81 |
| 30 alunos × 10 respostas × 30 dias | US$ 16,88 |

O total real varia com o histórico e as respostas. Não inclui câmbio, impostos, hospedagem ou chamadas de voz. Para avaliar pronúncia, seria necessário analisar áudio separadamente; a transcrição sozinha não mede os sons com precisão.

Fontes: [modelo e preços](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [dados da API](https://developers.openai.com/api/docs/guides/your-data), [WebLLM](https://webllm.mlc.ai/).
