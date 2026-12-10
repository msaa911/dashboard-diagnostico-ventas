# Genera app-icon.png (1024x1024) con las barras del tablero.
# Se usa como fuente para `npx tauri icon`, que arma los .ico y .png de src-tauri/icons.
#
# Uso: pwsh -File scripts/app-icon.ps1

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$salida = Join-Path $raiz 'app-icon.png'

$lado = 1024
$bmp = New-Object System.Drawing.Bitmap $lado, $lado
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(255, 11, 18, 32))

$azul = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 56, 189, 248))
$g.FillRectangle($azul, 190, 610, 130, 210)
$g.FillRectangle($azul, 420, 450, 130, 370)
$g.FillRectangle($azul, 650, 270, 130, 550)

$azul.Dispose()
$g.Dispose()
$bmp.Save($salida, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

Get-Item $salida | Select-Object FullName, Length
