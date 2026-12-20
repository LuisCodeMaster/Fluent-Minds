# Fluent Minds · Publicação na nuvem

**Ordem para publicar:** GitHub → Netlify → Neon → Render → conectar o Netlify ao Render.

Comece pela **etapa 3**. Depois da publicação, o computador da escola pode ficar desligado. Acesse o site e o painel do professor pelo endereço HTTPS do Netlify, inclusive pelo celular. O arquivo `Abrir site.cmd` serve apenas para testes locais.

O visitante acessa um único endereço HTTPS no Netlify. O Netlify envia as chamadas da área do aluno ao Render. O Render executa a API e guarda o banco no Neon. Você só precisa vincular o mesmo repositório privado aos dois serviços de hospedagem.

## Etapa 2 · Computador (opcional, apenas para desenvolvimento)

1. Na pasta FluentMinds deste computador, abra **Abrir site.cmd** e mantenha a janela aberta. No navegador, acesse `http://127.0.0.1:3874`.
2. Teste o cadastro e a área do aluno. A versão local usa o arquivo `%LOCALAPPDATA%\FluentMinds\escola.sqlite`. Esse banco não é enviado automaticamente à internet.
3. Para desenvolver em outro computador, instale o [Node.js 24](https://nodejs.org/), extraia o pacote e execute `npm ci`, `npm test`, `npm run build` e `npm start` na pasta do projeto.

## Etapa 3 · GitHub e Netlify

1. Extraia **FluentMinds-Unificado.zip** em uma pasta nova. O pacote contém o código dos dois serviços, incluindo `assets/`. Não envie o ZIP inteiro nem a pasta do banco ao repositório.
2. Em [GitHub → New repository](https://github.com/new), crie `fluent-minds` como **Private**. Escolha **uploading an existing file** e arraste os arquivos e pastas extraídos. Clique em **Commit changes**. Confira se `index.html`, `package.json`, `package-lock.json`, `netlify.toml` e `render.yaml` estão na raiz. Nunca envie `.env`, chaves ou cópias do banco.
3. No [Netlify](https://app.netlify.com/), escolha **Add new project → Import an existing project → GitHub** e selecione o repositório. O `netlify.toml` define Node 24, `npm run build`, publicação de `dist` e funções em `netlify/functions`. Não use Netlify Drop.
4. Anote o endereço final, por exemplo `https://fluent-minds-exemplo.netlify.app`. Use o domínio real do seu site, sem barra no fim. Se o site já está publicado, mantenha o mesmo projeto Netlify.
5. Até a etapa 4 o site usa Netlify Blobs. Não abra matrículas nessa fase: não há sincronização automática entre os bancos.

## Etapa 4 · Neon e Render

### A. Preparar o banco

1. Crie um projeto em [Neon](https://console.neon.tech/). Escolha uma região próxima à do serviço Render.
2. Em **Connect**, escolha uma conexão com pool e copie a URL PostgreSQL completa. Guarde-a no gerenciador de senhas como `DATABASE_URL`. Ela contém a senha do banco.
3. Se começar do zero, pule para B. Para levar cadastros existentes, faça a importação abaixo **antes de ativar a conexão do Netlify**.

**Importação opcional:** interrompa novos cadastros e alterações durante a mudança. Escolha apenas uma origem. Para a versão local, encerre o servidor e copie `escola.sqlite` para uma pasta privada. Para uma publicação anterior, baixe o item `school` do armazenamento `fm-school-v1` no Netlify e guarde-o como `escola.sqlite`. Preserve uma cópia original.

Com Node 24 e `npm ci` executado na pasta do projeto, crie ali um `.env` privado contendo `DATABASE_URL=` seguido da URL do Neon. No terminal, informe o caminho da cópia:

```powershell
npm run import:neon -- "C:\pasta-privada\escola.sqlite"
```

O comando verifica a cópia, remove sessões e links temporários do destino e recusa substituir um banco já existente. Não mescla cadastros. Depois, retire `DATABASE_URL` do `.env`. Se já existe um professor, use as credenciais anteriores.

### B. Criar o serviço Render

No [Render](https://dashboard.render.com/), selecione **New → Blueprint**, conecte o mesmo repositório e use o `render.yaml` da raiz. O serviço web executa `npm ci` e `npm run start:render`. Preencha:

| Variável no Render | Valor |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL copiada do Neon. |
| `FM_ORIGIN` | Endereço HTTPS exato do site Netlify, sem barra final. |
| `FM_PROXY_KEY` | Gere uma chave aleatória de 48 caracteres alfanuméricos em um gerenciador de senhas. Use a mesma chave no Netlify. |
| `FM_ADMIN_SETUP` | Outro código aleatório, diferente da chave acima, para ativar a conta do professor. |

Após o deploy, abra `https://SEU-SERVICO.onrender.com/health`. A resposta esperada é `{"ok":true}`. A página da escola fica no Netlify, não nesse endereço.

### C. Conectar o Netlify

No Netlify, em **Project configuration → Environment variables**, defina estas duas variáveis para **Functions** no ambiente **Production**:

| Variável no Netlify | Valor |
| --- | --- |
| `FM_RENDER_URL` | Endereço HTTPS fornecido pelo Render, sem `/health`. |
| `FM_PROXY_KEY` | A mesma chave privada criada no Render. |

Faça um novo deploy no Netlify. Definir apenas uma dessas variáveis não ativa uma conexão válida. Não coloque `DATABASE_URL` no navegador. A partir daqui, o código de ativação e as credenciais de e-mail são configurados no Render. Se mudar o domínio principal, atualize `FM_ORIGIN`.

### D. Conferir antes de convidar alunos

- Feche o servidor local e desligue o computador da escola. No celular, use os dados móveis e abra o endereço HTTPS do Netlify. Faça os testes abaixo nesse endereço.
- No endereço de produção, abra **Painel do professor** no rodapé, crie a conta com o código de ativação e teste o login. Remova `FM_ADMIN_SETUP` do Render após o primeiro cadastro.
- Crie um aluno de teste e conclua uma atividade. Saia, entre novamente e confira o progresso e o painel do professor.
- No editor SQL do Neon, rode `SELECT name, version, updated_at FROM fm_snapshots;`. A linha `school` deve aparecer e a versão deve mudar após salvar novos dados.
- Para uma escola pequena, mantemos o formato SQLite compatível com o computador: o PostgreSQL armazena o arquivo inteiro em uma linha `bytea`, com controle de versão. Não há tabelas PostgreSQL separadas de alunos. Cada chamada lê o arquivo, e cada alteração grava outra versão na mesma linha. A função diária do Netlify chama o Render para renovar sete cópias rotativas no mesmo banco. Mantenha também cópias privadas independentes.
- Planos gratuitos podem suspender serviços ociosos. Se o primeiro acesso demorar, abra `/health` no Render e recarregue o site. Verifique os limites atuais de cada plano. O envio por SMTP é opcional e requer uma hospedagem que permita as portas do provedor; o plano gratuito do Render bloqueia as portas SMTP comuns. Veja as variáveis de e-mail em `PUBLICAR.md`.

**Atualizações:** faça commits no mesmo repositório. Confira os deploys do Render e do Netlify. Remover as duas variáveis do Netlify volta a usar o banco separado de Blobs, não uma cópia atualizada do Neon.

## Abrir horários para aulas experimentais

1. No rodapé, entre em **Painel do professor → Publicar horários disponíveis**. Escolha o dia no calendário. O ponto verde indica que já há vagas.
2. Em **Vagas para aula experimental**, escolha o horário de Brasília, a duração (30, 45, 60 ou 90 minutos) e a repetição. A opção de 4 ou 8 semanas inclui a semana selecionada. Se houver conflito em qualquer semana, a série inteira é recusada.
3. Clique em **Publicar horário**. O site mostra apenas vagas futuras publicadas. Sem vagas, oferece contato pelo WhatsApp. Use **Retirar vaga** para fechar um horário livre.
4. Ao confirmar, o aluno reserva a vaga imediatamente. A reserva aparece no calendário e no painel; a agenda aberta consulta as mudanças a cada 10 segundos. A verificação de conflito ocorre no servidor a cada reserva. O site não envia mensagens do WhatsApp sozinho: compartilhe o link da aula com o aluno.
5. Para remarcar, combine a alteração com o aluno, cancele a reserva e publique o horário desejado. Cancelar não reabre a vaga automaticamente. Aulas antigas sem duração cadastrada contam como 60 minutos.

Publique os arquivos do servidor e do site na mesma atualização. Se usar o Render, confirme que o deploy da API terminou antes de divulgar o novo formulário.
