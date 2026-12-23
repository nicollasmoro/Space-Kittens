# Space Kittens

Jogo Android (Capacitor). O código do jogo fica em `www/`; o projeto Android em `android/`.
O dono não programa em JavaScript: explique em português, passo a passo.

## Versão

Não suba `versionCode` nem `versionName` sem ele pedir. Quando pedir, mude os três juntos:
`versionCode` e `versionName` em `android/app/build.gradle` e `window.SK_VER` em `www/index.html`.

## "Publica isso em teste interno" (ou "teste fechado")

No PC dele (Windows), na pasta do projeto:

1. Junte no GitHub só as PRs que ele mandou publicar. Se não estiver claro quais, pergunte.
2. Escreva o changelog curto, para jogador, em português e em inglês (até 500 caracteres cada),
   a partir do que mudou desde a última versão publicada.
3. Rode no PowerShell:
   - Teste interno: `.\scripts\publicar.ps1 -Faixa internal -Enviar -Notas "..." -NotasEn "..."`
   - Teste fechado: `.\scripts\publicar.ps1 -Faixa alpha -Enviar -Notas "..." -NotasEn "..."`
   - Teste fechado com a mesma versão que já está no interno: `.\scripts\publicar.ps1 -Faixa alpha -Promover -Notas "..." -NotasEn "..."`
4. Mostre a ele o resultado da última linha (versão, faixa e status) e o changelog enviado.

Se o script disser que o `versionCode` já foi usado, pare e avise: a versão precisa subir, e isso é decisão dele.
Nunca publique em produção. Não leia, mostre nem copie os segredos de `%USERPROFILE%\.space-kittens`,
o `.jks` nem a senha. Detalhes e configuração: `scripts/LEIA-ME.md`.
