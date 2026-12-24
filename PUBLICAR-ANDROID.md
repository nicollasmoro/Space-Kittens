# Space Kittens: como publicar no Android

## 1. Depois de baixar estas mudanças (uma vez só)

```bash
npm install
npx cap sync android
```

Depois abra no Android Studio (`npx cap open android`) e rode no emulador.

> Não rode `npx capacitor-assets generate`, porque ele sobrescreve o ícone adaptativo novo.

## 2. Keystore (assinatura da Play Store)

Na pasta `android/`, rode o comando abaixo. Ele vai pedir uma senha, que **só você** deve saber.

```bash
keytool -genkeypair -v -keystore space-kittens-release.jks -alias spacekittens -keyalg RSA -keysize 2048 -validity 10000
```

Depois copie `android/keystore.properties.example` para `android/keystore.properties` e preencha as senhas.
Os dois arquivos ficam fora do Git. **Faça backup deles**, porque sem eles você não consegue atualizar o app.

Para gerar e publicar no Teste interno ou fechado com um comando, veja `scripts/LEIA-ME.md`.
À mão: Android Studio → *Build → Generate Signed App Bundle*
(o arquivo sai em `android/app/build/outputs/bundle/release/app-release.aab`).

A cada nova versão, aumente `versionCode` (e `versionName`) em `android/app/build.gradle`.

## 3. Anúncios (AdMob)

1. Crie o app no [AdMob](https://admob.google.com) e um bloco de anúncio do tipo **Premiado**.
2. Em `android/app/src/main/res/values/strings.xml`, troque `admob_app_id` pelo seu **App ID** (ele tem `~`).
3. Em `www/native-bridge.js`, preencha `admobRewardedId` com o ID do **bloco** (ele tem `/`).
4. No AdMob, marque o app como direcionado a crianças ou a público misto, com classificação de conteúdo **G**.

Enquanto os IDs estiverem vazios, aparecem anúncios de **teste**. Nunca publique assim.

## 4. Loja de faíscas vermelhas (Google Play Billing)

O jogo vende 6 pacotes de faíscas vermelhas (produtos consumíveis). O app fala direto com o Google Play
(plugin `BillingPlugin.java`, sem RevenueCat e sem servidor). A loja só aparece no jogo quando os dois passos abaixo estiverem feitos.

1. **Chave de licença.** Play Console → *Monetizar com o Google Play* → *Configuração da monetização* → *Licenciamento*.
   Copie a chave inteira (texto longo que começa com `MIIB`) e cole entre as aspas de `play_license_key`
   em `android/app/src/main/res/values/strings.xml`. Ela serve para o celular conferir que cada compra veio mesmo do Google.
2. **Produtos.** Play Console → *Monetizar com o Google Play* → *Produtos* → *Produtos de aquisição única* → *Criar produto*.
   Para cada linha, crie o produto com o ID exatamente igual, um nome, uma descrição curta, uma opção de compra
   com o preço em reais (a Play Console converte para os outros países) e clique em *Ativar*:

   | ID do produto | Nome na loja | Preço |
   | --- | --- | --- |
   | `vermelhas_100` | Saquinho: 100 faíscas vermelhas | R$ 19,90 |
   | `vermelhas_270` | Bolsa: 270 faíscas vermelhas | R$ 49,90 |
   | `vermelhas_580` | Baú: 580 faíscas vermelhas | R$ 99,90 |
   | `vermelhas_1250` | Cofre: 1.250 faíscas vermelhas | R$ 199,90 |
   | `vermelhas_2000` | Tesouro cósmico: 2.000 faíscas vermelhas | R$ 299,90 |
   | `vermelhas_3500` | Galáxia vermelha: 3.500 faíscas vermelhas | R$ 499,90 |

3. **Testar sem pagar.** Play Console (tela inicial, fora do app) → *Configurações* → *Teste de licença*: adicione o seu e-mail
   e o dos testadores. Para essas contas a compra aparece com "Cartão de teste, sempre aprovado" e nada é cobrado.
   A compra só funciona com o app instalado pela Play Store (Teste interno ou fechado), não pelo Android Studio.

Como a entrega funciona: o Google confirma a compra → o celular confere a assinatura → o jogo soma as vermelhas e salva
(com um código da compra, para nunca entregar duas vezes) → só então a compra é consumida no Google. Se o app fechar no meio,
a entrega termina na próxima vez que o jogo abrir. Pagamento pendente (boleto, Pix) só entrega quando o Google confirma o pagamento.
Logcat: filtros `SK loja` e `SKBilling`.

Sem servidor, a conferência é feita no próprio celular. Um app modificado (pirata) consegue enganar essa conferência e ganhar
vermelhas sem pagar. Como o jogo não tem disputa entre jogadores, isso só afeta quem trapaceia. Se um dia tiver placar ou
itens trocáveis, vale conferir as compras num servidor (API do Google Play Developer).

## 5. Play Console: o que preencher

- **Política de privacidade:** `docs/privacy.html`. Ative o GitHub Pages (*Settings → Pages → branch main, pasta /docs*).
  O link fica assim: `https://nicollasmoro.github.io/Space-Kittens/privacy.html`. Troque `SEU_EMAIL_AQUI` no arquivo antes.
- **Público-alvo:** se incluir menores de 13 anos, o app entra no programa Famílias (o app já está configurado para isso).
- **Segurança dos dados:** o app coleta *Informações do app e desempenho / IDs do dispositivo* via AdMob. Com a loja, marque também *Informações financeiras → Histórico de compras* (coletado, não compartilhado, para funcionalidade do app), porque o código de cada compra vai junto no save da nuvem. Os dados do pagamento ficam só com o Google e não precisam ser declarados.
- **Classificação do conteúdo:** refaça o questionário e responda *Sim* para compras de itens digitais. As compras não têm itens aleatórios (não são caixas de prêmio).
  Nenhum dado é vendido. Os dados vão criptografados. O usuário pode apagar tudo desinstalando o jogo.
- **Anúncios:** marque "Sim, contém anúncios".
- **Teste fechado:** contas pessoais novas precisam de 12 testadores durante 14 dias antes da produção.

## 6. Testar em aparelho de verdade

O emulador não mostra notch nem mede bem o desempenho. Teste em pelo menos um celular físico:
botão voltar, tela cheia, vídeo de recompensa (de teste) e a orientação deitada.
