# Progresso na nuvem (Google Play Games)

A partir da versão 1.06, o Space Kittens guarda o progresso na conta Google Play Games
do jogador. Se ele apagar e instalar o jogo de novo, ou trocar de celular, o progresso volta.
É grátis (o Google guarda até 3 MB por save; o nosso tem poucos KB).

O código já está pronto, com o ID do projeto (`149431060188`).

**Situação em 20/12:** a configuração na Play Console está feita e publicada (Jogos salvos ligado,
tela de consentimento OAuth externa publicada, credencial Android com o SHA-1 da chave de
assinatura, testers). O único item aberto na lista da Play Console, "Adicione o SDK ao seu APK",
fecha sozinho quando a versão 1.06 (com este código) for enviada.

Se algum tester não conseguir entrar no Play Games, crie uma segunda credencial Android com o
SHA-1 da chave de assinatura anterior (passo 3).

## O que o jogo faz

- Ao abrir, o Play Games faz login sozinho (aparece o aviso "Conectado como…" do Google).
- Se não conseguir, nada muda: o jogo segue salvando no celular. Em Ajustes aparece
  "Progresso na nuvem" com o botão **Conectar**.
- Logado, o jogo baixa a nuvem e junta com o save do celular. Se a nuvem trouxe algo novo,
  o jogo recarrega direto no menu e mostra "Progresso recuperado da sua conta Google Play Games".
- Depois, cada mudança sobe para a nuvem (no máximo uma vez por minuto) e também quando o app
  vai para segundo plano. Sem internet, o próprio Google guarda e envia quando voltar.
- Regra para juntar os dois saves, sem perder progresso: recordes, corridas, mundo mais longe
  e chefes ficam com o maior; estrelas, coleção e dicas vistas somam; habilidades ficam com o
  maior nível; "sem anúncios" fica se um dos dois tiver; faíscas vêm do save com mais corridas.
- Não vão para a nuvem: idioma, som, qualidade e outros ajustes do aparelho, e os fantasmas do
  Desafio Diário.

## Sua parte na Play Console (uma vez só)

Os nomes dos menus estão em português, com o inglês entre parênteses.

### 1. Criar o projeto do Play Games Services

1. Na Play Console, abra o Space Kittens.
2. Vá em **Aumentar usuários (Grow users) > Play Games Services > Configuração e gerenciamento
   (Setup and management) > Configuração (Configuration)**.
3. Escolha **Não, meu jogo não usa APIs do Google (No, my game doesn't use Google APIs)**,
   confirme o nome do jogo e clique em **Criar (Create)**.
4. Em **Propriedades (Properties) > Editar propriedades (Edit properties)**: preencha o nome
   de exibição e ligue **Jogos salvos (Saved Games)**. Salve.

O **ID do projeto** aparece logo embaixo do nome do jogo nessa página (só números,
com uns 10 a 12 dígitos). É esse número que você me manda.

### 2. Tela de consentimento OAuth (no Google Cloud)

1. Ainda na Configuração, na seção **Credenciais (Credentials)**, clique em **Configurar
   (Configure)** e siga o link para o Google Cloud.
2. Configure a tela de consentimento como **Externo (External)**, com o nome do jogo e o seu
   e-mail de suporte.
3. Nos escopos, deixe `games` e `games_lite` (nenhum dos dois pede verificação do Google).
4. Enquanto estiver testando, adicione os testers em **Usuários de teste (Test users)**.
   Antes de lançar para todo mundo, clique em **Publicar app (Publish app)** nessa tela.
5. Volte para a Play Console e clique em **Concluído (Done)**.

### 3. Credencial Android (cliente OAuth)

1. Em **Credenciais (Credentials)**, clique em **Adicionar credencial (Add credential) > Android**.
2. Nome: Space Kittens. Clique em **Criar cliente OAuth (Create OAuth client)**. Abre o Google Cloud:
   - Tipo: **Android**
   - Nome do pacote: `com.nicollasmoro.spacekittens`
   - **Impressão digital do certificado SHA-1**: copie da Play Console em
     **Testar e lançar (Test and release) > Configuração (Setup) > Integridade do app (App integrity)
     > Assinatura de apps (App signing)**, o campo **Certificado da chave de assinatura de apps
     (App signing key certificate) > SHA-1**.
   - Clique em **Criar (Create)**.
3. Volte para a Play Console, clique em **Concluído (Done)**, escolha o cliente criado na lista
   e clique em **Salvar alterações (Save changes)**.
4. Se você quiser testar instalando pelo Android Studio (sem passar pela Play Store), crie uma
   **segunda** credencial igual, usando o SHA-1 do **Certificado da chave de upload (Upload key
   certificate)**, que fica na mesma página. Pela faixa Alpha só a primeira é necessária.

### 4. Testers

1. Vá em **Play Games Services > Configuração e gerenciamento > Testadores (Testers)**.
2. Adicione o seu e-mail (sem isso o Play Games não funciona na sua conta) e os dos testers,
   ou, na aba **Faixas de lançamento (Release tracks)**, adicione a faixa **Teste fechado - Alpha**.
   Pode levar algumas horas para valer.

### 5. ID do projeto

Já está no app: `149431060188`, em `android/app/src/main/res/values/strings.xml`
(`game_services_project_id`). Se um dia trocar o projeto do Play Games, troque esse número.

### 6. Antes de lançar para todo mundo

- Publique a tela de consentimento no Google Cloud (passo 2.4).
- Publique a configuração do Play Games em **Play Games Services > Publicar jogo (Publish game)**
  **antes** de publicar a versão do jogo.

## Como testar (depois que o ID estiver no app)

1. `git pull`, `npx cap sync android` e gere a versão no Android Studio.
2. Instale pela faixa Alpha. Ao abrir, deve aparecer "Conectado como…" do Google.
   Em Ajustes, "Progresso na nuvem" deve dizer "Conectado como (seu nome)".
3. Jogue uma corrida, espere um minuto (ou minimize o app) e veja "Salvo na nuvem às …".
4. Desinstale, instale de novo e abra: o jogo deve recarregar no menu com o aviso
   "Progresso recuperado" e o seu recorde, faíscas e habilidades de volta.
5. O Google diz que os Jogos salvos podem levar até 24 horas para ativar depois de ligar.
   Se aparecer erro ao salvar, espere ou limpe os dados do app Google Play Services no celular.

Se der erro, Ajustes mostra uma frase em vermelho na linha "Progresso na nuvem".
Um print dela ajuda a descobrir o motivo.
