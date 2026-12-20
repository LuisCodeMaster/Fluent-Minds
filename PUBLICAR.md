# Publicar a Fluent Minds no Netlify

Para usar **computador, GitHub, Netlify, Neon e Render**, siga [ETAPAS.md](ETAPAS.md).
As instruções abaixo descrevem a opção de usar somente o Netlify, sem `FM_RENDER_URL` e `FM_PROXY_KEY`.

O projeto usa **um site Netlify com Functions e Blobs**. O endereço `nome-escolhido.netlify.app` dispensa comprar um domínio. O projeto não requer conta em serviço pago de IA ou integração bancária. Hospedagem, processamento, armazenamento, e-mail e tráfego estão sujeitos aos limites de cada plano gratuito. Mantenha a recarga automática de créditos desativada. Vídeos e uso intenso do chat consomem a franquia.

## 1. Enviar os arquivos

1. Extraia `FluentMinds-Unificado.zip`, incluindo a pasta `assets/`. Não faça upload do ZIP no Netlify Drop. Esse método não instala os pacotes nem prepara a API.
2. Crie um repositório **privado** no GitHub. Em “Add file → Upload files”, envie o conteúdo extraído, incluindo as pastas `Image`, `media` e `netlify`. Confirme que `package.json` e `netlify.toml` estão na raiz. Faça o commit.
3. No Netlify selecione “Add new project → Import an existing project”, conecte o repositório e selecione o plano gratuito.
4. Use os valores de `netlify.toml`: Node 24, comando `npm run build`, pasta publicada `dist`, funções em `netlify/functions`. O build copia somente os arquivos do navegador. Nunca publique a raiz como pasta estática.

## 2. Ativar o professor

Em **Project configuration → Environment variables**, crie `FM_ADMIN_SETUP` com um código longo e aleatório gerado por um gerenciador de senhas. Disponibilize a variável para Functions no ambiente de produção. Não coloque o código no GitHub, em HTML ou em prints. Configure `AWS_LAMBDA_JS_RUNTIME` como `nodejs24.x` se a versão de execução das Functions não acompanhar o Node 24 selecionado para o build.

Após alterações nas variáveis, inicie um novo deploy. Abra o site, vá até o rodapé → **Painel do professor** e use o código para criar a conta do Luis. Depois de criar e testar a conta, retire a variável de ativação e faça outro deploy. A conta continuará no banco. Os cookies de sessão expiram em 24h; o cadastro permanece.

O banco online começa vazio. A versão local permanece privada no computador. Não envie `.env`, `node_modules`, arquivos `.sqlite`, backups ou senhas ao GitHub.

## 3. E-mail (opcional)

Para confirmação de e-mail no cadastro, recuperação de senha e lembretes, use uma conta de e-mail da escola com SMTP habilitado. Exemplo com Gmail: ative a verificação em duas etapas na Conta Google e crie uma senha de app se a conta permitir.

| Variável | Valor |
| --- | --- |
| `SMTP_USER` | Endereço de e-mail do remetente |
| `SMTP_PASS` | Senha de aplicativo, sem espaços |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |

Use as variáveis de produção do Netlify. No PC elas podem ser configuradas em um arquivo `.env` na pasta do projeto, uma linha `NOME=valor` por variável, com dependências instaladas por `npm ci`. Reinicie o servidor local. Ative o SMTP antes de convidar alunos e teste com uma conta que você controla. O serviço usa links de uso único de 30 minutos. Sem SMTP, o cadastro funciona, mas não há envio de e-mails nem recuperação por link.

O aluno pode ativar lembretes em **Agenda e tarefas** depois de confirmar o e-mail. A função agendada diária no Netlify roda às 9h de Brasília e prepara avisos de aulas e vencimentos do dia seguinte. No computador, a rotina roda com o primeiro backup do dia enquanto o servidor estiver ligado.

## 4. Conferir a publicação

- Em Functions, confirme que `api` e `daily` aparecem. No site, cadastre um aluno de teste, conclua uma atividade, saia e entre novamente. Confira também a presença do aluno no painel do professor.
- No celular, abra o endereço HTTPS. No Android use “Instalar app” ou o menu do navegador. No iPhone use Safari → Compartilhar → Adicionar à Tela de Início. É preciso internet para entrar e sincronizar.
- Para aulas ao vivo, abra Calendário, selecione a data, salve a aula e clique em **Google Meet**. Crie uma reunião na conta Google do professor e cole a URL na aula. O aluno encontra a sala em Agenda e tarefas.
- No Tutor Oliver, o download do modelo aberto é opcional, por dispositivo e navegador, com WebGPU. Nenhum token de serviço de IA é necessário. A comparação de fala usa transcrição do navegador, sem pontuação fonética clínica.
- Configure o Pix e confira o QR no aplicativo bancário antes de cobrar. O relatório aceita CSV de créditos liquidados com o cabeçalho `data;valor;txid;id_transacao`, por exemplo `2030-01-20;60,00;FM1;E123456`. O sistema exige valor e TXID correspondentes, sem repetir a transação. Se o extrato não trouxer os identificadores, confira manualmente. Não há acesso direto ao banco.
- Reveja preços, condições e aviso de privacidade com as informações definitivas da escola.

## 5. Dados e cópias

Em **Data & Storage → Blobs → fm-school-v1**, `school` é o banco SQLite da escola. O arquivo é privado. A função diária mantém sete cópias rotativas `backup-0` até `backup-6`. Faça também downloads privados de segurança. O banco permanece entre deploys no mesmo site. A implementação é destinada a uma escola pequena: cada requisição acessa o arquivo completo, com gravações condicionais para evitar perda de alterações simultâneas. Revise o consumo do plano conforme aumentar o número de alunos.

Os testes automatizados podem ser executados com Node 24: `npm ci`, `npm test` e `npm run build`.

## 6. Recursos visuais

A fotografia da página inicial foi fornecida para o site e usada no formato retrato. O retrato de Luis foi recortado da captura original, sem o fundo escuro e sem o ícone de edição, tratado e ampliado para 1024 × 1024 em `Image/1.jpg`. O logotipo é o original da Fluent Minds. As fontes Plus Jakarta Sans e Instrument Serif são servidas localmente, com licenças em `OFL.txt` e `serif-license.txt`.

A imagem de compartilhamento é `Image/social.jpg` (1200 × 630). As metatags `og:image` e `twitter:image` usam o caminho relativo `Image/social.jpg`; depois de publicar, troque essas duas ocorrências em `index.html` pela URL absoluta, por exemplo `https://seu-site.netlify.app/Image/social.jpg`, para que a pré-visualização apareça em todos os aplicativos.
