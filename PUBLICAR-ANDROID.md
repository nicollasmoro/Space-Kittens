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

## 4. Loja de fagulhas (Google Play + RevenueCat)

1. No Play Console → *Monetizar → Produtos no app*, crie os produtos com os mesmos IDs:
   `sparks_500`, `sparks_1100`, `sparks_2400`, `sparks_6500`, `sparks_14000`, `sparks_30000`, `sparks_80000` e `no_ads`.
   O Play Console só libera isso depois que você envia um primeiro `.aab` (pode ser para teste interno).
2. Crie uma conta no [RevenueCat](https://www.revenuecat.com) e conecte o Play Console (conta de serviço).
3. Importe os produtos. Marque `no_ads` como **não consumível** e os `sparks_*` como **consumíveis**.
4. Em `www/native-bridge.js`, preencha `revenueCatAndroidKey` (começa com `goog_`).

Sem a chave, a loja continua escondida e o jogo funciona normalmente.

## 5. Play Console: o que preencher

- **Política de privacidade:** `docs/privacy.html`. Ative o GitHub Pages (*Settings → Pages → branch main, pasta /docs*).
  O link fica assim: `https://nicollasmoro.github.io/Space-Kittens/privacy.html`. Troque `SEU_EMAIL_AQUI` no arquivo antes.
- **Público-alvo:** se incluir menores de 13 anos, o app entra no programa Famílias (o app já está configurado para isso).
- **Segurança dos dados:** o app coleta *Informações do app e desempenho / IDs do dispositivo* via AdMob, e *Histórico de compras* via RevenueCat.
  Nenhum dado é vendido. Os dados vão criptografados. O usuário pode apagar tudo desinstalando o jogo.
- **Anúncios:** marque "Sim, contém anúncios".
- **Teste fechado:** contas pessoais novas precisam de 12 testadores durante 14 dias antes da produção.

## 6. Testar em aparelho de verdade

O emulador não mostra notch nem mede bem o desempenho. Teste em pelo menos um celular físico:
botão voltar, tela cheia, vídeo de recompensa (de teste) e a orientação deitada.
