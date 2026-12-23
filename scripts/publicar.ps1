<#
  Gera o bundle assinado do Space Kittens e, SÓ com -Enviar, publica no Teste interno ou no Teste fechado (Alpha).

  .\scripts\publicar.ps1 -Verificar                                      só testa o acesso à Play Console
  .\scripts\publicar.ps1 -Faixa internal                                 gera o bundle, não envia nada
  .\scripts\publicar.ps1 -Faixa internal -Enviar -Notas "..." -NotasEn "..."   gera e envia
  .\scripts\publicar.ps1 -Faixa alpha -Promover -Notas "..." -NotasEn "..."    leva a versão do build.gradle,
                                                  já enviada (ex.: no Teste interno), para o Teste fechado

  Faixas: internal (Teste interno) e alpha (Teste fechado). Produção não é aceita.
  O versionCode e o versionName vêm do android/app/build.gradle, sem somar nada: a versão só
  sobe quando você pede. Se o versionCode já foi usado na Play Console, para antes do build.
#>
param(
    [ValidateSet('internal', 'alpha')]
    [string]$Faixa,
    [switch]$Enviar,
    [switch]$Verificar,
    [switch]$Promover,
    [string]$Notas,
    [string]$NotasEn,
    [switch]$Rascunho,
    [switch]$SemEnviarRevisao
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'publicacao-comum.ps1')
[Console]::OutputEncoding = [Text.Encoding]::UTF8   # o node escreve em UTF-8

function Write-Etapa($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Assert-Ok($oque) { if ($LASTEXITCODE -ne 0) { throw "$oque falhou (código $LASTEXITCODE)." } }

function Invoke-Play([string[]]$Argumentos) {
    if (-not (Test-Path $ArqConta)) { throw 'Falta a conta de serviço. Rode configurar-publicacao.ps1 -ContaServico "chave.json".' }
    try {
        $env:SK_CONTA_SERVICO = ConvertTo-Texto (Import-Clixml $ArqConta)
        $env:SK_FAIXA = $Faixa
        $env:SK_NOTAS = $Notas
        $env:SK_NOTAS_EN = $NotasEn
        $env:SK_RASCUNHO = [string][int][bool]$Rascunho
        $env:SK_SEM_REVISAO = [string][int][bool]$SemEnviarRevisao
        $saida = & node (Join-Path $PSScriptRoot 'play-api.js') @Argumentos
        Assert-Ok 'A chamada à Play Console'
        $saida | ConvertFrom-Json
    } finally {
        Remove-Item Env:SK_CONTA_SERVICO, Env:SK_FAIXA, Env:SK_NOTAS, Env:SK_NOTAS_EN, Env:SK_RASCUNHO, Env:SK_SEM_REVISAO -ErrorAction SilentlyContinue
    }
}

if ($Notas.Length -gt 500) { throw 'As notas em português passam do limite de 500 caracteres da Play Store.' }
if ($NotasEn.Length -gt 500) { throw 'As notas em inglês passam do limite de 500 caracteres da Play Store.' }

if ($Verificar) {
    $estado = Invoke-Play 'estado'
    Write-Host "Acesso OK. Maior versionCode na Play Console: $($estado.maiorVersionCode)" -ForegroundColor Green
    foreach ($f in $estado.faixas) {
        $v = ($f.versoes | ForEach-Object { "$($_.codigos -join ',') ($($_.status))" }) -join '; '
        Write-Host "  $($f.faixa): $v"
    }
    return
}

if (-not $Faixa) { throw 'Diga a faixa: -Faixa internal (Teste interno) ou -Faixa alpha (Teste fechado).' }
if (($Enviar -or $Promover) -and -not $Notas) { throw 'Falta o changelog: -Notas "..." (português) e -NotasEn "..." (inglês).' }
if (($Enviar -or $Promover) -and -not $NotasEn) { throw 'Falta o changelog em inglês: -NotasEn "...".' }

if ($Promover) {
    # Não gera nada: o mesmo bundle (mesmo versionCode) vai para outra faixa.
    Push-Location $Raiz
    try {
        git pull --ff-only origin main
        Assert-Ok 'git pull'
        $gradleTxt = Get-Content 'android\app\build.gradle' -Raw
        $VersionCode = [int][regex]::Match($gradleTxt, 'versionCode\s+(\d+)').Groups[1].Value
        $nome = [regex]::Match($gradleTxt, 'versionName\s+"([^"]+)"').Groups[1].Value
    } finally { Pop-Location }
    Write-Etapa "Levando a versão $nome ($VersionCode) para a faixa $Faixa"
    $r = Invoke-Play 'promover', "$VersionCode"
    Write-Host "Pronto: versão $nome ($($r.versionCode)) na faixa $($r.faixa), status $($r.status)." -ForegroundColor Green
    return
}

Push-Location $Raiz
try {
    $Keystore = Get-Keystore
    if (-not (Test-Path $ArqSenha)) { throw 'Falta a senha do keystore. Rode configurar-publicacao.ps1 -Senha.' }
    if (-not (Test-Path $Keystore)) { throw "Keystore não encontrado: $Keystore. Rode configurar-publicacao.ps1 -Keystore ""caminho do .jks""." }
    $jdk = Find-Jdk21

    Write-Etapa 'Baixando a versão mais nova (git pull)'
    $ramo = git rev-parse --abbrev-ref HEAD
    if ($ramo -ne 'main') { throw "O repositório está no ramo '$ramo', não no main." }
    $mudancas = git diff --numstat HEAD   # só conteúdo; ignora diferença de fim de linha
    if ($mudancas) { throw "Há mudanças sem commit; nada foi feito:`n$($mudancas -join "`n")" }
    git pull --ff-only origin main
    Assert-Ok 'git pull'
    if (git log --oneline origin/main..HEAD) { throw 'Há commits locais que não estão no GitHub. Envie-os antes de publicar.' }

    Write-Etapa 'Conferindo a versão'
    $gradleTxt = Get-Content 'android\app\build.gradle' -Raw
    $VersionCode = [int][regex]::Match($gradleTxt, 'versionCode\s+(\d+)').Groups[1].Value
    $nome = [regex]::Match($gradleTxt, 'versionName\s+"([^"]+)"').Groups[1].Value
    $skVer = [regex]::Match((Get-Content 'www\index.html' -Raw), "window\.SK_VER='([^']+)'").Groups[1].Value
    if ($skVer -and $skVer -ne $nome) { throw "O versionName ($nome) não bate com o SK_VER do www/index.html ($skVer)." }
    if ($Enviar -or (Test-Path $ArqConta)) {
        $naPlay = (Invoke-Play 'estado').maiorVersionCode
        if ($VersionCode -le $naPlay) {
            throw "O versionCode $VersionCode (versão $nome) já foi usado ou é menor que o maior da Play Console ($naPlay). Suba a versão no build.gradle antes de publicar."
        }
    } else {
        Write-Host 'Sem conta de serviço: não deu para conferir se esse versionCode já foi usado.' -ForegroundColor Yellow
    }
    Write-Host "versionCode $VersionCode, versionName $nome"

    # npm ci instala exatamente o package-lock.json (é o npm install que não mexe no lock).
    Write-Etapa 'Atualizando dependências (npm ci)'
    npm.cmd ci --no-audit --no-fund
    Assert-Ok 'npm ci'

    Write-Etapa 'Sincronizando o Capacitor (npx cap sync android)'
    npx.cmd --no-install cap sync android
    Assert-Ok 'cap sync'
    # O cap sync regrava estes arquivos trocando só o fim de linha; sem mudança de conteúdo,
    # atualiza o índice para isso não atrapalhar o próximo git pull.
    foreach ($g in 'android/app/capacitor.build.gradle', 'android/capacitor.settings.gradle') {
        if (-not (git diff --numstat HEAD -- $g)) { git -c core.safecrlf=false add -- $g }
    }
    $sujo = git diff --numstat HEAD
    if ($sujo) { Write-Host "Aviso: o cap sync mudou arquivos do repositório (o bundle sai com eles):`n$($sujo -join "`n")" -ForegroundColor Yellow }

    Write-Etapa 'Gerando o bundle assinado (Gradle)'
    $aab = Join-Path $Raiz 'android\app\build\outputs\bundle\release\app-release.aab'
    if (Test-Path $aab) { Remove-Item $aab }   # para nunca enviar um bundle antigo
    $segredo = Import-Clixml $ArqSenha
    $inj = @{
        'JAVA_HOME' = $jdk
        'ORG_GRADLE_PROJECT_android.injected.signing.store.file' = $Keystore
        'ORG_GRADLE_PROJECT_android.injected.signing.store.password' = ConvertTo-Texto $segredo.Store
        'ORG_GRADLE_PROJECT_android.injected.signing.key.alias' = $Alias
        'ORG_GRADLE_PROJECT_android.injected.signing.key.password' = ConvertTo-Texto $segredo.Chave
    }
    $javaAntes = $env:JAVA_HOME
    try {
        foreach ($k in $inj.Keys) { [Environment]::SetEnvironmentVariable($k, $inj[$k], 'Process') }
        Push-Location 'android'
        try { .\gradlew.bat clean bundleRelease --no-daemon --console=plain } finally { Pop-Location }
        Assert-Ok 'O build do Gradle'
    } finally {
        foreach ($k in $inj.Keys) { [Environment]::SetEnvironmentVariable($k, $null, 'Process') }
        $env:JAVA_HOME = $javaAntes
    }
    if (-not (Test-Path $aab)) { throw "O Gradle terminou, mas não achei $aab" }
    $assinatura = (& (Join-Path $jdk 'bin\keytool.exe') -printcert -jarfile $aab) -join "`n"
    if ($assinatura -notmatch [regex]::Escape($Sha1Upload)) {
        throw "O bundle não saiu assinado com a chave de upload (SHA-1 $Sha1Upload). Nada foi enviado."
    }
    $manifesto = Get-ChildItem 'android\app\build\intermediates\bundle_manifest\release' -Recurse -Filter AndroidManifest.xml | Select-Object -First 1
    if (-not $manifesto -or -not (Select-String -Path $manifesto.FullName -SimpleMatch "android:versionCode=`"$VersionCode`"" -Quiet)) {
        throw "O bundle não saiu com o versionCode $VersionCode. Nada foi enviado."
    }
    Write-Host "Bundle assinado: $aab" -ForegroundColor Green

    if (-not $Enviar) {
        Write-Host "`nNada foi enviado. Para publicar na faixa $Faixa, rode com -Enviar -Notas ""..."" -NotasEn ""..."" ." -ForegroundColor Yellow
        return
    }
    Write-Etapa "Enviando para a faixa $Faixa"
    $r = Invoke-Play 'enviar', $aab, "$VersionCode"
    Write-Host "Enviado: versão $nome ($($r.versionCode)) na faixa $($r.faixa), status $($r.status)." -ForegroundColor Green
} finally {
    Pop-Location
}
