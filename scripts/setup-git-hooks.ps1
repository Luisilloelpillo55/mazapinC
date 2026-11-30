$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot

git -C $repositoryRoot config core.hooksPath .githooks
if ($LASTEXITCODE -ne 0) {
  throw 'No se pudo configurar la carpeta de hooks de Git.'
}

Write-Host 'Hooks locales configurados: test:gate se ejecutará antes de commit y push.'
