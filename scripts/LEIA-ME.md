# Publicar na faixa Alpha

Nada vai para a Play Console sem o parâmetro `-Enviar`.

| Comando | O que faz |
|---|---|
| `.\scripts\publicar-alpha.ps1 -Verificar` | Testa o acesso e lista as faixas. Não muda nada. |
| `.\scripts\publicar-alpha.ps1` | `git pull`, `cap sync`, gera o bundle assinado. Não envia. |
| `.\scripts\publicar-alpha.ps1 -Enviar -Notas "Correções"` | Faz tudo e publica para os testadores. |

Outras opções: `-Faixa nome` (outra faixa), `-VersionCode 2000` (força o número), `-Rascunho`
(app ainda não publicado em nenhuma faixa) e `-SemEnviarRevisao` (quando o Google exige envio manual para revisão).

**Versões.** O `versionCode` é o maior entre Play Console, `build.gradle` e último envio, mais 1. Ele é passado
direto ao build, sem editar o `build.gradle`. O `versionName` (1.04 etc.) continua vindo do `build.gradle` e
precisa bater com o `SK_VER` do `www/index.html`.

**Revisão.** Se uma versão anterior ainda estiver em revisão, o envio novo a cancela e manda tudo junto.

## Configurar (uma vez por PC)

1. **Senha do keystore:** `.\scripts\configurar-publicacao.ps1 -Senha`. Ela é conferida no keystore antes de ser guardada.
2. **Conta de serviço, no Google Cloud** (<https://console.cloud.google.com>):
   1. Crie um projeto, por exemplo `space-kittens-publicar`.
   2. Em *APIs e serviços → Biblioteca*, ative **Google Play Android Developer API**.
   3. Em *IAM e administrador → Contas de serviço*, crie uma conta, por exemplo `publicador`. Não dê nenhum papel do Cloud.
   4. Abra a conta → *Chaves → Adicionar chave → Criar nova chave → JSON*. O arquivo é baixado.
3. **Permissão, na Play Console** (<https://play.google.com/console>):
   1. *Usuários e permissões → Convidar novos usuários*, com o e-mail da conta de serviço (`...iam.gserviceaccount.com`).
   2. Em *Permissões do app*, adicione só o Space Kittens e marque **Ver informações do app (somente leitura)** e
      **Liberar apps para as faixas de teste**. Não marque a de produção nem a de admin.
   3. *Convidar usuário*.
4. **Guardar a chave:** `.\scripts\configurar-publicacao.ps1 -ContaServico "C:\caminho\da\chave.json"` e apague o `.json` baixado.
5. **Testar:** `.\scripts\publicar-alpha.ps1 -Verificar`.

## Onde ficam os segredos

Em `%USERPROFILE%\.space-kittens`, fora do repositório e cifrados pelo Windows: só a sua conta, neste PC, abre.
Isso **não é backup**. Guarde o `android\space-kittens-release.jks` e a senha também em outro lugar, como um gerenciador de senhas.
