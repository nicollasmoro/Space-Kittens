<#
  Guarda os segredos de publicação neste PC, fora do repositório (%USERPROFILE%\.space-kittens).
  Os arquivos são cifrados pelo Windows (DPAPI): só a sua conta, neste PC, consegue abrir.

  .\scripts\configurar-publicacao.ps1 -Senha
  .\scripts\configurar-publicacao.ps1 -ContaServico "C:\caminho\da\chave.json"
#>
param(
    [switch]$Senha,
    [string]$ContaServico
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'publicacao-comum.ps1')

if (-not $Senha -and -not $ContaServico) { throw 'Use -Senha ou -ContaServico "caminho do .json".' }
New-Item -ItemType Directory -Force $Cofre | Out-Null

if ($Senha) {
    if (-not (Test-Path $Keystore)) { throw "Keystore não encontrado: $Keystore" }
    $store = Read-Host 'Senha do keystore' -AsSecureString
    $chave = Read-Host "Senha da chave '$Alias' (Enter = a mesma)" -AsSecureString
    if ($chave.Length -eq 0) { $chave = $store }
    $keytool = Join-Path (Find-Jdk21) 'bin\keytool.exe'
    try {
        $env:SK_TESTE_STORE = ConvertTo-Texto $store
        $env:SK_TESTE_CHAVE = ConvertTo-Texto $chave
        # -certreq usa a chave privada, então confere as duas senhas e o alias.
        $saida = & $keytool -certreq -keystore $Keystore -alias $Alias -storepass:env SK_TESTE_STORE -keypass:env SK_TESTE_CHAVE
        if ($LASTEXITCODE -ne 0) { throw "Senha ou alias incorretos. Nada foi guardado.`n$($saida -join "`n")" }
    } finally {
        Remove-Item Env:SK_TESTE_STORE, Env:SK_TESTE_CHAVE -ErrorAction SilentlyContinue
    }
    [pscustomobject]@{ Store = $store; Chave = $chave } | Export-Clixml $ArqSenha
    Write-Host "Senha conferida e guardada (cifrada) em $ArqSenha" -ForegroundColor Green
}

if ($ContaServico) {
    $texto = [IO.File]::ReadAllText((Resolve-Path $ContaServico).Path)
    $json = $texto | ConvertFrom-Json
    if ($json.type -ne 'service_account' -or -not $json.private_key) { throw 'Esse arquivo não é uma chave JSON de conta de serviço.' }
    ConvertTo-SecureString $texto -AsPlainText -Force | Export-Clixml $ArqConta
    Write-Host "Conta $($json.client_email) guardada (cifrada) em $ArqConta" -ForegroundColor Green
    Write-Host "Agora apague o original, que está sem proteção: $ContaServico" -ForegroundColor Yellow
}
