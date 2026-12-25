# Space Kittens no iPhone

O jogo é o mesmo código do Android (pasta `www/`). A pasta `ios/` é o projeto do Xcode.
O Android não muda: `npx cap sync android` e o `scripts/publicar.ps1` continuam iguais.

## O que é diferente no iPhone

| Parte | Android | iPhone |
|---|---|---|
| Compras (faíscas vermelhas) | Google Play Billing (`BillingPlugin.java`) | StoreKit 2 da Apple (`SKBillingPlugin.swift`), mesmos 6 IDs |
| Save na nuvem | Google Play Games (`PlayGamesPlugin.java`) | iCloud, sem tela de login (`SKICloudPlugin.swift`) |
| Anúncios | AdMob Android | AdMob iOS, com a pergunta de rastreamento da Apple (ATT) |
| Tela deitada na partida | `OrientationPlugin.java` | `SKOrientationPlugin.swift` + `SKViewController.swift` |

No código do jogo, tudo que é do iPhone fica atrás de `IOS` em `www/native-bridge.js` e `www/cloud-save.js`.

## Antes de publicar na App Store (fica com você)

1. Conta no Apple Developer Program (pessoa física).
2. No App Store Connect: criar o app com o pacote `com.nicollasmoro.spacekittens` e os 6 produtos
   como **Consumível**: `vermelhas_100`, `vermelhas_270`, `vermelhas_580`, `vermelhas_1250`, `vermelhas_2000`, `vermelhas_3500`.
3. No AdMob: criar o app iOS e um bloco "Premiado". Trocar:
   - o App ID em `ios/App/App/Info.plist` (`GADApplicationIdentifier`, hoje é o de teste do Google);
   - `admobRewardedIdIos` em `www/native-bridge.js` (vazio = anúncio de teste).
4. No Xcode (num Mac ou num Mac na nuvem): escolher o seu time em Signing & Capabilities e ligar
   **iCloud > Key-value storage** e **In-App Purchase**.
5. Testar pelo TestFlight e mandar para a revisão.

## Comandos (num Mac)

```
npm ci
npx cap sync ios
npx cap open ios
```

O GitHub também compila o iPhone sozinho em cada PR (aba Actions, "Conferir builds"), sem assinar nem enviar nada.
