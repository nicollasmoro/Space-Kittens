# Funções usadas por configurar-publicacao.ps1 e publicar-alpha.ps1.
$Raiz = Split-Path -Parent $PSScriptRoot
$Cofre = Join-Path $env:USERPROFILE '.space-kittens'   # fora do repositório
$ArqSenha = Join-Path $Cofre 'keystore.xml'
$ArqConta = Join-Path $Cofre 'conta-servico.xml'
$ArqUltimo = Join-Path $Cofre 'ultimo-version-code.txt'
$Keystore = Join-Path $Raiz 'android\space-kittens-release.jks'
$Alias = 'spacekittens'

function ConvertTo-Texto([Security.SecureString]$Segredo) {
    (New-Object Net.NetworkCredential('', $Segredo)).Password
}

# O Gradle 8.14 deste projeto precisa do JDK 21 (o Android Studio atual vem com o 25).
function Find-Jdk21 {
    $candidatos = @()
    $cfg = Join-Path $Raiz 'android\.gradle\config.properties'
    if (Test-Path $cfg) {
        $linha = Get-Content $cfg | Where-Object { $_ -like 'java.home=*' } | Select-Object -First 1
        if ($linha) { $candidatos += ($linha -replace '^java\.home=', '') -replace '\\(.)', '$1' }
    }
    $candidatos += @(Get-ChildItem "$env:USERPROFILE\.jdks" -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    foreach ($c in $candidatos) {
        $release = Join-Path $c 'release'
        if ((Test-Path $release) -and (Select-String -Path $release -Pattern '^JAVA_VERSION="21' -Quiet)) { return $c }
    }
    throw 'Não achei o JDK 21. No Android Studio: Settings > Build Tools > Gradle > Gradle JDK > Download JDK > versão 21.'
}
