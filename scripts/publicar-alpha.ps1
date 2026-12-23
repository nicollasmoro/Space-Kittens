# Atalho antigo: o mesmo que .\scripts\publicar.ps1 -Faixa alpha (Teste fechado).
param([switch]$Enviar, [switch]$Verificar, [switch]$Promover, [string]$Notas, [string]$NotasEn, [switch]$Rascunho, [switch]$SemEnviarRevisao)
$p = @{ Faixa = 'alpha' } + $PSBoundParameters
& (Join-Path $PSScriptRoot 'publicar.ps1') @p
exit $LASTEXITCODE
