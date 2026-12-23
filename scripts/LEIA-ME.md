# Publicar no Teste interno ou no Teste fechado

Um comando, no PowerShell, na pasta do projeto. Ele faz: `git pull`, `npm ci`, `npx cap sync android`,
build do Gradle, bundle assinado e envio para a Play Console com o changelog em português e inglês.
Nada vai para a Play Console sem `-Enviar` (ou `-Promover`).

| Comando | O que faz |
|---|---|
| `.\scripts\publicar.ps1 -Verificar` | Testa o acesso e lista as faixas. Não muda nada. |
| `.\scripts\publicar.ps1 -Faixa internal` | Gera o bundle assinado. Não envia. |
| `.\scripts\publicar.ps1 -Faixa internal -Enviar -Notas "pt" -NotasEn "en"` | Gera e publica no **Teste interno**. |
| `.\scripts\publicar.ps1 -Faixa alpha -Enviar -Notas "pt" -NotasEn "en"` | Gera e publica no **Teste fechado**. |
| `.\scripts\publicar.ps1 -Faixa alpha -Promover -Notas "pt" -NotasEn "en"` | Leva a versão que já está no Teste interno para o Teste fechado, sem gerar nem enviar de novo. |

Só as faixas `internal` e `alpha` são aceitas. Produção continua sendo pela Play Console.

**Versão.** O `versionCode` e o `versionName` vêm do `android/app/build.gradle`, sem somar nada. Se aquele
`versionCode` já foi usado na Play Console, o script para antes do build e avisa: suba a versão primeiro.
O `versionName` precisa bater com o `SK_VER` do `www/index.html`.

**Changelog.** Até 500 caracteres em cada idioma. Se a página da loja não tiver um dos idiomas, as notas
desse idioma ficam de fora e o script avisa.

**Revisão.** Se uma versão anterior ainda estiver em revisão, o envio novo a cancela e manda tudo junto.
Opções raras: `-Rascunho` (app ainda rascunho) e `-SemEnviarRevisao` (quando o Google exige envio manual).

## Configurar (uma vez por PC)

1. **Onde está a chave:** `.\scripts\configurar-publicacao.ps1 -Keystore "C:\caminho\space-kittens-release.jks"`.
   Só grava o caminho. O arquivo não é movido nem copiado.
2. **Senha da chave:** `.\scripts\configurar-publicacao.ps1 -Senha`. Ela é conferida no keystore, junto com a
   impressão digital da chave de upload da Play Console, antes de ser guardada.
3. **Conta de serviço, no Google Cloud** (<https://console.cloud.google.com>), no projeto `space-kittens`:
   1. *APIs e serviços → Biblioteca*: ative **Google Play Android Developer API**.
   2. *IAM e administrador → Contas de serviço → Criar conta de serviço*, nome `publicador`. Não dê nenhum papel.
   3. Abra a conta → *Chaves → Adicionar chave → Criar nova chave → JSON*. O arquivo é baixado.
4. **Permissão, na Play Console** (<https://play.google.com/console>):
   1. *Usuários e permissões → Convidar novos usuários*, com o e-mail da conta de serviço (`...iam.gserviceaccount.com`).
   2. *Permissões do app → Adicionar app → Space Kittens*. Marque só **Ver informações do app (somente leitura)**
      e **Liberar apps para as faixas de teste**. Nada de produção nem de admin. *Convidar usuário*.
5. **Guardar a chave JSON:** `.\scripts\configurar-publicacao.ps1 -ContaServico "C:\caminho\da\chave.json"`
   e depois apague o `.json` baixado.
6. **Testar:** `.\scripts\publicar.ps1 -Verificar`. A permissão pode levar alguns minutos para valer.

## Onde ficam os segredos

Em `%USERPROFILE%\.space-kittens`, fora do repositório e cifrados pelo Windows: só a sua conta, neste PC, abre.
Isso **não é backup**. Guarde o `.jks` e a senha também em outro lugar, como um gerenciador de senhas.
