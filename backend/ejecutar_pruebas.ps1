# Ejecuta todas las pruebas de la sección 6 y deja los reportes en la carpeta reportes\
#   .\ejecutar_pruebas.ps1                  todas las pruebas
#   .\ejecutar_pruebas.ps1 -Repeticiones 50 cambia las repeticiones de rendimiento (por defecto 30)
param([int]$Repeticiones = 30)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:GOLOSINAS_REPETICIONES = "$Repeticiones"
if (Test-Path reportes) { Remove-Item reportes -Recurse -Force }

python -m pytest `
    --cov=app --cov-branch `
    --cov-report=term `
    --cov-report=html:reportes/cobertura `
    --junitxml=reportes/junit.xml `
    --html=reportes/reporte_pruebas.html --self-contained-html

Write-Host ""
Write-Host "Reportes generados en: $PSScriptRoot\reportes" -ForegroundColor Green
Write-Host "  resultados_seccion6.md   matrices de caja negra, caja blanca y rendimiento (envíaselo a Claude)"
Write-Host "  reporte_pruebas.html     reporte de pytest para las capturas de la sección 7.3"
Write-Host "  cobertura\index.html     cobertura de sentencias y ramas"
