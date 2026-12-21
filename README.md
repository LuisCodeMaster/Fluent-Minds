# FluentMinds — projeto unificado

O site, a área do aluno e o painel do professor usam a mesma API e a mesma sessão.

## Fluent Minds 2.0

- Em **Trilha → Vídeos, provas e simulados**, há 40 microaulas de 24 segundos, duas trocas de fala por unidade, 40 revisões com três questões e dois simulados por nível. As avaliações reutilizam as atividades da trilha, sem certificação de proficiência. A primeira aprovação com pelo menos 80% concede XP.
- **Oficina de palavras**: 1.200 questões de tradução com progresso local e dicionário FreeDict de 9.834 entradas. Consulte `assets/freedict-license.txt`. A seleção prioriza palavras frequentes (lista de referência: https://github.com/oprogramador/most-common-words-by-language). Traduções automáticas de exercícios podem ter mais de um sentido; revise o vocabulário antes de usá-lo em avaliações formais.
- Visitante: teste, demonstração, PDF A1 e 5 exercícios por navegador/dia. Free: primeiro módulo e uma microaula por nível, 10 exercícios e 3 conversas iniciadas por conta/dia. A contagem reinicia à meia-noite de Brasília. No GitHub Pages, o limite é local, sem conta ou nota; reservas e matrículas seguem pelo WhatsApp.
- Premium: em Mensalidades, emita a primeira cobrança para a solicitação. Confira o Pix no extrato, confirme o recebimento e clique em Ativar matrícula Premium. A confirmação integrada também exige ativação pelo professor. Suspender mantém XP e histórico. O atraso de mensalidades posteriores não suspende automaticamente.
- No Premium, baixe a microaula com a voz escolhida para estudar offline por até 24 horas. A última tentativa pendente de cada prova fica no navegador até a sincronização com a mesma conta. Sair da conta remove o cache privado. Arquivos já salvos pelo aluno não podem ser recolhidos.
- Publique apenas `dist`. O servidor entrega `_premium` pela API após validar a sessão. Um repositório público expõe os arquivos-fonte e o histórico independentemente desses controles; use armazenamento privado para material confidencial.
- **Conquistas** mostra ligas semanais e desafios de sete dias. Compartilhe o código em **Indicar um amigo**. Em **Dispositivos e segurança**, encerre outras sessões.
- **Professor**: indicadores de visitas, contas, reservas, ativações e receita mensal projetada; registros de aula compartilhados no calendário, erros por aluno e histórico administrativo. Visitas contam sessões de aba, não visitantes únicos.

### Serviços opcionais

Configure as variáveis de `.env.example` apenas no servidor da API. Valide o envio SMTP antes de definir `FM_TEACHER_MFA=1`. O link de confirmação do professor vale dez minutos. Para Google, registre a origem HTTPS com `/` final como URI de retorno OAuth. O login Google com o mesmo e-mail de um aluno já cadastrado entra na mesma conta e preserva progresso, XP e senha; se o cadastro por senha ainda não tinha sido confirmado, o vínculo invalida a senha antiga e o aluno pode criar outra por “Esqueci a senha”. Professor continua entrando pelo painel com senha e MFA. Para notificações, gere o par VAPID, configure também `VAPID_SUBJECT` e ative os avisos na agenda do aluno. O Azure Speech recebe o áudio apenas quando o aluno solicita análise; até 15 segundos por envio. A escola registra notas e a palavra para treino.

### Recuperação

Os backups diários são verificados antes da rotação. Para testar uma cópia SQLite baixada ou local, execute `node recovery.mjs backup.sqlite`. Para restaurar, use `node recovery.mjs backup.sqlite escola-recuperada.sqlite`. O destino deve ser novo. A ferramenta remove sessões e links de acesso da cópia. Com o servidor parado, preserve o banco anterior e use a cópia recuperada como `escola.sqlite` em uma pasta `FM_DATA` separada. Confira cadastros, agenda, progresso e pagamentos antes da troca definitiva. O comando não altera o armazenamento remoto.

## Executar no Windows

Instale o Node.js 24 ou superior e abra **Abrir site.cmd**. Na primeira execução com o pacote extraído, o instalador baixa as dependências. Mantenha o terminal aberto e acesse <http://127.0.0.1:3874>.

Pelo terminal, na pasta do projeto:

```powershell
npm ci
npm test
npm run build
npm start
```

Na primeira utilização, clique em **Painel do professor** no rodapé. Use o código exibido no terminal para criar a conta e publique os horários da aula experimental. O servidor local usa `%LOCALAPPDATA%\FluentMinds\escola.sqlite`. Defina `FM_DATA` para usar outro diretório.

## Fluxos

- `index.html`: site, simulações, treino de fala, materiais de A1 a B2, planos, agenda e painéis.
- `teste.html`: 20 questões, resultado de A1 a B2, revisão e material do nível indicado. O treino adicional de 12 questões serve para revisar temas. Resultados antigos continuam acessíveis.
- `aulas.html`: Present Perfect, flashcards, áudio, impressão, quiz de cinco perguntas e vagas reais da agenda.
- Se entrar na conta antes de praticar, a pontuação final é salva e fica disponível ao professor. As respostas individuais dessas duas páginas ficam no navegador. O XP é concedido uma vez por atividade.
- São 40 módulos de três atividades (leitura, escuta e escrita), com 30 atividades por nível de A1 a B2. O progresso da trilha anterior é migrado ao abrir o banco. Certificados existentes continuam disponíveis em Boletim.
- Em Conquistas, ajuste as metas, resgate bônus e escolha acessórios do Oliver. O calendário mostra os dias de prática e as aulas. Bônus não contam para alcançar a próxima meta.
- Em Tarefas, o professor publica uma aula com exercício corrigido por resposta exata ou envia tarefas individuais. Aulas publicadas aparecem em Agenda e tarefas.
- Em Conversação e nos ditados, escolha sotaque e velocidade. Os quatro pacotes de 288 trechos foram sintetizados com Kokoro-82M v1.0. O pacote de cada voz é carregado no primeiro uso. Textos novos do tutor usam a síntese do navegador. Em Recursos gratuitos → Treino e módulos offline, revise 48 termos sem registrar XP. O uso offline é Premium.

## Cobranças e lembretes

- Em Mensalidades, marque “Repetir todo mês” para emitir uma fatura sete dias antes do vencimento (dias 1 a 28). Suspender a matrícula cancela a programação. Não há débito automático. Os recibos usam a opção de impressão “Salvar como PDF”.
- Sem `MP_ACCESS_TOKEN`, use a chave Pix do professor e confirme pelo extrato. Para Pix integrado, configure o token privado do Mercado Pago no servidor da API, com Pix habilitado. O servidor cria o pagamento em `/v1/payments` e consulta o provedor a cada 15 segundos enquanto o QR está aberto, a cada dois minutos no servidor local e na rotina diária em nuvem. Valide a conta com credenciais de teste antes de usar em produção.
- Configure SMTP conforme `.env.example`. Alunos com e-mail confirmado podem ativar lembretes na agenda. A rotina diária verifica aulas e vencimentos de amanhã e envia o incentivo de segunda-feira para quem não praticou desde ontem. O servidor local precisa estar ligado para executar a rotina.

## Manutenção

`assets/perfil.js` contém contatos, biografia e foto. `assets/app.js` contém os exercícios das páginas de estudo. `assets/escola.js` compartilha a comunicação com a API e as faixas de nivelamento. `public-files.mjs` lista os arquivos públicos do servidor e do build.

Veja [O que revisar](INFORMACOES-A-PREENCHER.md), [Uso local](Como%20usar.txt) e [Tutor Oliver](TUTOR-IA.md).

## Publicação

Use o código unificado com `assets/`, `Image/`, `media/` e `netlify/`. O arquivo `FluentMinds.zip` é a versão anterior da plataforma. A pasta `dist/` contém somente o frontend; a API precisa ser implantada junto.

- [Netlify com Functions e Blobs](PUBLICAR.md)
- [Netlify com Render e Neon](ETAPAS.md)

Foto da página inicial: [Pexels, imagem 4458554](https://www.pexels.com/photo/4458554/), adaptada para o layout.

Saudação do Oliver (`media/hello.mp3`): voz americana `af_heart`, sintetizada com Kokoro-82M v1.0. O navegador reproduz o arquivo local sem baixar o modelo.

Os bancos local e remoto são independentes. Consulte `ETAPAS.md` para importar cadastros existentes.
