# Prepara el icono base (1024x1024) desde el master de marca.
# El master es la fuente de verdad: packaging/branding/icon-master-1024.png.
# Se usa como entrada para `npx tauri icon`, que arma el set de src-tauri/icons.
#
# Uso: pwsh -File scripts/app-icon.ps1

$ErrorActionPreference = 'Stop'

$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$master = Join-Path $raiz 'packaging\branding\icon-master-1024.png'
$salida = Join-Path $raiz 'app-icon.png'

if (-not (Test-Path -LiteralPath $master)) {
  throw "No existe el master de marca: $master"
}

Copy-Item -LiteralPath $master -Destination $salida -Force

Get-Item -LiteralPath $salida | Select-Object FullName, Length
