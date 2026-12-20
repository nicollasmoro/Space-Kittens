<#
  Gera o bundle assinado do Space Kittens e, SÓ com -Enviar, publica na faixa Alpha.

  .\scripts\publicar-alpha.ps1 -Verificar              só testa o acesso à Play Console
  .\scripts\publicar-alpha.ps1                         gera o bundle, não envia nada
  .\scripts\publicar-alpha.ps1 -Enviar -Notas "..."    gera e envia aos testadores

  O versionCode é o maior já usado + 1 e vai direto para o build: o build.gradle não é
  alterado, então o próximo git pull não dá conflito. O versionName vem do build.gradle.
#>
param(
    [switch]$Enviar,
    [switch]$Verificar,
    [string]$Notas,
    [string]$Faixa = 'alpha',
    [int]$VersionCode,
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
        $env:SK_RASCUNHO = [string][int][bool]$Rascunho
        $env:SK_SEM_REVISAO = [string][int][bool]$SemEnviarRevisao
        $saida = & node (Join-Path $PSScriptRoot 'play-api.js') @Argumentos
        Assert-Ok 'A chamada à Play Console'
        $saida | ConvertFrom-Json
    } finally {
        Remove-Item Env:SK_CONTA_SERVICO, Env:SK_FAIXA, Env:SK_NOTAS, Env:SK_RASCUNHO, Env:SK_SEM_REVISAO -ErrorAction SilentlyContinue
    }
}

if ($Notas.Length -gt 500) { throw 'As notas da versão passam do limite de 500 caracteres da Play Store.' }

if ($Verificar) {
    $estado = Invoke-Play 'estado'
    Write-Host "Acesso OK. Maior versionCode na Play Console: $($estado.maiorVersionCode)" -ForegroundColor Green
    foreach ($f in $estado.faixas) {
        $v = ($f.versoes | ForEach-Object { "$($_.codigos -join ',') ($($_.status))" }) -join '; '
        Write-Host "  $($f.faixa): $v"
    }
    return
}

Push-Location $Raiz
try {
    if (-not (Test-Path $ArqSenha)) { throw 'Falta a senha do keystore. Rode configurar-publicacao.ps1 -Senha.' }
    if (-not (Test-Path $Keystore)) { throw "Keystore não encontrado: $Keystore" }
    $jdk = Find-Jdk21

    Write-Etapa 'Baixando a versão mais nova (git pull)'
    $ramo = git rev-parse --abbrev-ref HEAD
    if ($ramo -ne 'main') { throw "O repositório está no ramo '$ramo', não no main." }
    $mudancas = git diff --numstat HEAD   # só conteúdo; ignora diferença de fim de linha
    if ($mudancas) { throw "Há mudanças sem commit; nada foi feito:`n$($mudancas -join "`n")" }
    $antes = git rev-parse HEAD
    git pull --ff-only origin main
    Assert-Ok 'git pull'
    if (git log --oneline origin/main..HEAD) { throw 'Há commits locais que não estão no GitHub. Envie-os antes de publicar.' }
    if (-not (Test-Path 'node_modules') -or (git diff --name-only $antes HEAD -- package-lock.json)) {
        Write-Etapa 'Atualizando dependências (npm ci)'
        npm.cmd ci
        Assert-Ok 'npm ci'
    }

    Write-Etapa 'Sincronizando o Capacitor'
    npx.cmd --no-install cap sync android
    Assert-Ok 'cap sync'
    # O cap sync regrava estes arquivos trocando só o fim de linha; sem mudança de conteúdo,
    # atualiza o índice para isso não atrapalhar o próximo git pull.
    foreach ($g in 'android/app/capacitor.build.gradle', 'android/capacitor.settings.gradle') {
        if (-not (git diff --numstat HEAD -- $g)) { git -c core.safecrlf=false add -- $g }
    }

    Write-Etapa 'Escolhendo o versionCode'
    $gradleTxt = Get-Content 'android\app\build.gradle' -Raw
    $doArquivo = [int][regex]::Match($gradleTxt, 'versionCode\s+(\d+)').Groups[1].Value
    $nome = [regex]::Match($gradleTxt, 'versionName\s+"([^"]+)"').Groups[1].Value
    $ultimo = if (Test-Path $ArqUltimo) { [int](Get-Content $ArqUltimo -Raw) } else { 0 }
    $naPlay = 0
    if ($Enviar -or (Test-Path $ArqConta)) { $naPlay = (Invoke-Play 'estado').maiorVersionCode }
    else { Write-Host 'Sem conta de serviço: não dá para consultar a Play Console; o número pode ser baixo demais.' -ForegroundColor Yellow }
    $maior = ($doArquivo, $ultimo, $naPlay | Measure-Object -Maximum).Maximum
    if (-not $VersionCode) { $VersionCode = $maior + 1 }
    elseif ($VersionCode -le $naPlay) { throw "O versionCode $VersionCode não é maior que o da Play Console ($naPlay)." }
    Write-Host "versionCode $VersionCode, versionName $nome"

    Write-Etapa 'Gerando o bundle assinado'
    $aab = Join-Path $Raiz 'android\app\build\outputs\bundle\release\app-release.aab'
    if (Test-Path $aab) { Remove-Item $aab }   # para nunca enviar um bundle antigo
    $segredo = Import-Clixml $ArqSenha
    $inj = @{
        'JAVA_HOME' = $jdk
        'SK_VERSION_CODE' = "$VersionCode"
        'ORG_GRADLE_PROJECT_android.injected.signing.store.file' = $Keystore
        'ORG_GRADLE_PROJECT_android.injected.signing.store.password' = ConvertTo-Texto $segredo.Store
        'ORG_GRADLE_PROJECT_android.injected.signing.key.alias' = $Alias
        'ORG_GRADLE_PROJECT_android.injected.signing.key.password' = ConvertTo-Texto $segredo.Chave
    }
    $javaAntes = $env:JAVA_HOME
    try {
        foreach ($k in $inj.Keys) { [Environment]::SetEnvironmentVariable($k, $inj[$k], 'Process') }
        Push-Location 'android'
        try { .\gradlew.bat bundleRelease --init-script ..\scripts\versao.init.gradle --no-daemon --console=plain } finally { Pop-Location }
        Assert-Ok 'O build do Gradle'
    } finally {
        foreach ($k in $inj.Keys) { [Environment]::SetEnvironmentVariable($k, $null, 'Process') }
        $env:JAVA_HOME = $javaAntes
    }
    if (-not (Test-Path $aab)) { throw "O Gradle terminou, mas não achei $aab" }
    $assinatura = & (Join-Path $jdk 'bin\keytool.exe') -printcert -jarfile $aab
    if (-not ($assinatura -match 'SHA256:')) { throw 'O bundle saiu sem assinatura.' }
    $manifesto = Get-ChildItem 'android\app\build\intermediates\bundle_manifest\release' -Recurse -Filter AndroidManifest.xml | Select-Object -First 1
    if (-not $manifesto -or -not (Select-String -Path $manifesto.FullName -SimpleMatch "android:versionCode=`"$VersionCode`"" -Quiet)) {
        throw "O bundle não saiu com o versionCode $VersionCode. Nada foi enviado."
    }
    Write-Host "Bundle assinado: $aab" -ForegroundColor Green

    if (-not $Enviar) {
        Write-Host "`nNada foi enviado. Para publicar na faixa $Faixa, rode com -Enviar." -ForegroundColor Yellow
        return
    }
    Write-Etapa "Enviando para a faixa $Faixa"
    $r = Invoke-Play 'enviar', $aab, "$VersionCode"
    Set-Content $ArqUltimo $VersionCode
    Write-Host "Enviado: versão $nome ($($r.versionCode)) na faixa $($r.faixa), status $($r.status)." -ForegroundColor Green
} finally {
    Pop-Location
}
