#requires -Version 5.1
<#
  DoIT — generator brand asseta (Quiet Luxury / champagne).
  Koristi samo System.Drawing (Windows PowerShell 5.1), bez eksternih biblioteka.

  Generiše:
    - web: public/icon-192.png, icon-512.png, favicon-32x32.png, favicon-16x16.png,
           apple-touch-icon.png, og-image.png
    - Android: mipmap-* ic_launcher / ic_launcher_round / ic_launcher_foreground,
               sve splash.png varijante
    - iOS: AppIcon-512@2x.png (1024) i Splash.imageset splash (2732)
    - XML: values/ic_launcher_background.xml (#0B0A09), drawable/ic_launcher_background.xml

  Pokretanje:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/generate-brand-assets.ps1
#>
param(
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$script:Root = $Root
$script:HexBg = '#0B0A09'
$script:HexAccent = '#C6A667'
$script:HexInk = '#14120E'
$script:HexCream = '#E8D7AE'
$script:HexWord = '#F4EEDF'

$script:SerifFamily = New-Object System.Drawing.FontFamily('Palatino Linotype')
$script:SansFamily = New-Object System.Drawing.FontFamily('Segoe UI')

function Get-Color {
  param([string]$Hex, [int]$Alpha = 255)
  $c = [System.Drawing.ColorTranslator]::FromHtml($Hex)
  return [System.Drawing.Color]::FromArgb($Alpha, $c.R, $c.G, $c.B)
}

function Initialize-Graphics {
  param([System.Drawing.Graphics]$G)
  $G.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $G.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $G.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $G.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $G.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
}

function New-RoundRectPath {
  param([single]$X, [single]$Y, [single]$W, [single]$H, [single]$R)
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  if ($R -le 0.01) {
    $path.AddRectangle((New-Object System.Drawing.RectangleF($X, $Y, $W, $H)))
    return $path
  }
  $d = [single]($R * 2)
  $path.AddArc($X, $Y, $d, $d, 180, 90)
  $path.AddArc($X + $W - $d, $Y, $d, $d, 270, 90)
  $path.AddArc($X + $W - $d, $Y + $H - $d, $d, $d, 0, 90)
  $path.AddArc($X, $Y + $H - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-TextPathAtHeight {
  param(
    [string]$Text,
    [System.Drawing.FontFamily]$Family,
    [System.Drawing.FontStyle]$Style,
    [single]$TargetHeight
  )
  $fmt = [System.Drawing.StringFormat]::GenericTypographic
  $origin = New-Object System.Drawing.PointF(0, 0)
  $probe = New-Object System.Drawing.Drawing2D.GraphicsPath
  $probe.AddString($Text, $Family, [int]$Style, [single]100, $origin, $fmt)
  $pb = $probe.GetBounds()
  $probe.Dispose()
  if ($pb.Height -le 0) { throw "Prazan tekst: $Text" }
  $scale = $TargetHeight / $pb.Height
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddString($Text, $Family, [int]$Style, [single](100 * $scale), $origin, $fmt)
  return $path
}

function Move-Path {
  param([System.Drawing.Drawing2D.GraphicsPath]$Path, [single]$Dx, [single]$Dy)
  $m = New-Object System.Drawing.Drawing2D.Matrix(1, 0, 0, 1, $Dx, $Dy)
  $Path.Transform($m)
  $m.Dispose()
}

function Fill-TextPathAt {
  param(
    [System.Drawing.Graphics]$G,
    [System.Drawing.Drawing2D.GraphicsPath]$Path,
    [single]$Left,
    [single]$Top,
    [System.Drawing.Brush]$Brush
  )
  $b = $Path.GetBounds()
  Move-Path -Path $Path -Dx ($Left - $b.X) -Dy ($Top - $b.Y)
  $G.FillPath($Brush, $Path)
  $Path.Dispose()
}

function Fill-TextPathCentered {
  param(
    [System.Drawing.Graphics]$G,
    [System.Drawing.Drawing2D.GraphicsPath]$Path,
    [single]$Cx,
    [single]$Cy,
    [System.Drawing.Brush]$Brush
  )
  $b = $Path.GetBounds()
  Move-Path -Path $Path -Dx (($Cx - $b.Width / 2) - $b.X) -Dy (($Cy - $b.Height / 2) - $b.Y)
  $G.FillPath($Brush, $Path)
  $Path.Dispose()
}

function Draw-BrandTile {
  param([System.Drawing.Graphics]$G, [single]$Cx, [single]$Cy, [single]$Size)
  $x = $Cx - $Size / 2
  $y = $Cy - $Size / 2
  $radius = $Size * 0.24
  $tilePath = New-RoundRectPath -X $x -Y $y -W $Size -H $Size -R $radius
  $tileBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexAccent))
  $G.FillPath($tileBrush, $tilePath)
  $tileBrush.Dispose()
  $tilePath.Dispose()

  $glyph = New-TextPathAtHeight -Text 'D' -Family $script:SerifFamily -Style ([System.Drawing.FontStyle]::Bold) -TargetHeight ($Size * 0.50)
  $ink = New-Object System.Drawing.SolidBrush((Get-Color $script:HexInk))
  Fill-TextPathCentered -G $G -Path $glyph -Cx $Cx -Cy $Cy -Brush $ink
  $ink.Dispose()
}

function Draw-Wordmark {
  param([System.Drawing.Graphics]$G, [single]$Cx, [single]$Top, [single]$Height, [switch]$SingleColor)
  $doPath = New-TextPathAtHeight -Text 'Do' -Family $script:SerifFamily -Style ([System.Drawing.FontStyle]::Bold) -TargetHeight $Height
  $itPath = New-TextPathAtHeight -Text 'IT' -Family $script:SerifFamily -Style ([System.Drawing.FontStyle]::Bold) -TargetHeight $Height
  $bDo = $doPath.GetBounds()
  $bIt = $itPath.GetBounds()
  $gap = $Height * 0.015
  $total = $bDo.Width + $gap + $bIt.Width
  $startX = $Cx - $total / 2

  $brushA = New-Object System.Drawing.SolidBrush((Get-Color $script:HexWord))
  $brushB = if ($SingleColor) { $brushA } else { New-Object System.Drawing.SolidBrush((Get-Color $script:HexAccent)) }
  Fill-TextPathAt -G $G -Path $doPath -Left $startX -Top $Top -Brush $brushA
  Fill-TextPathAt -G $G -Path $itPath -Left ($startX + $bDo.Width + $gap) -Top $Top -Brush $brushB
  $brushA.Dispose()
  if (-not $SingleColor) { $brushB.Dispose() }
}

function Draw-CenteredText {
  param(
    [System.Drawing.Graphics]$G,
    [string]$Text,
    [System.Drawing.FontFamily]$Family,
    [single]$FontSizePx,
    [single]$Cx,
    [single]$Cy,
    [System.Drawing.Color]$Color
  )
  $font = New-Object System.Drawing.Font($Family, $FontSizePx, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object System.Drawing.SolidBrush($Color)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = New-Object System.Drawing.RectangleF(($Cx - 1000), ($Cy - 100), 2000, 200)
  $G.DrawString($Text, $font, $brush, $rect, $fmt)
  $fmt.Dispose()
  $brush.Dispose()
  $font.Dispose()
}

function Save-Bitmap {
  param([System.Drawing.Bitmap]$Bitmap, [string]$RelativePath)
  $full = Join-Path $script:Root $RelativePath
  $dir = Split-Path -Parent $full
  if (-not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  $Bitmap.Save($full, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Host ("  png  {0} ({1}x{2})" -f $RelativePath, $Bitmap.Width, $Bitmap.Height)
}

function New-CanvasBitmap {
  param([int]$Width, [int]$Height, [bool]$Opaque = $false)
  $format = if ($Opaque) { [System.Drawing.Imaging.PixelFormat]::Format24bppRgb } else { [System.Drawing.Imaging.PixelFormat]::Format32bppArgb }
  return New-Object System.Drawing.Bitmap($Width, $Height, $format)
}

function Save-AppIcon {
  param(
    [string]$RelativePath,
    [int]$Size,
    [ValidateSet('square', 'round', 'adaptive')]
    [string]$Shape = 'square',
    [single]$TileRatio = 0.68,
    [bool]$Opaque = $true
  )
  $bmp = New-CanvasBitmap -Width $Size -Height $Size -Opaque ($Opaque -and $Shape -ne 'adaptive')
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Initialize-Graphics -G $g
  $g.Clear([System.Drawing.Color]::Transparent)

  $cx = [single]($Size / 2)
  $cy = [single]($Size / 2)

  if ($Shape -eq 'adaptive') {
    Draw-BrandTile -G $g -Cx $cx -Cy $cy -Size ($Size * $TileRatio)
  } elseif ($Shape -eq 'round') {
    $clip = New-Object System.Drawing.Drawing2D.GraphicsPath
    $clip.AddEllipse(0, 0, $Size, $Size)
    $g.SetClip($clip)
    $bgBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexBg))
    $g.FillPath($bgBrush, $clip)
    $bgBrush.Dispose()
    Draw-BrandTile -G $g -Cx $cx -Cy $cy -Size ($Size * $TileRatio)
    $g.ResetClip()
    $clip.Dispose()
  } else {
    $bgBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexBg))
    $g.FillRectangle($bgBrush, 0, 0, $Size, $Size)
    $bgBrush.Dispose()
    Draw-BrandTile -G $g -Cx $cx -Cy $cy -Size ($Size * $TileRatio)
  }

  $g.Dispose()
  Save-Bitmap -Bitmap $bmp -RelativePath $RelativePath
  $bmp.Dispose()
}

function Save-OgImage {
  param([string]$RelativePath = 'public/og-image.png', [int]$Width = 1200, [int]$Height = 630)
  $bmp = New-CanvasBitmap -Width $Width -Height $Height -Opaque $true
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Initialize-Graphics -G $g
  $bgBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexBg))
  $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
  $bgBrush.Dispose()

  $cx = [single]($Width / 2)
  $tileSize = 128
  $tileCy = 192
  Draw-BrandTile -G $g -Cx $cx -Cy $tileCy -Size $tileSize

  $wordTop = $tileCy + ($tileSize / 2) + 34
  Draw-Wordmark -G $g -Cx $cx -Top $wordTop -Height 84

  $dividerBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexAccent 150))
  $g.FillRectangle($dividerBrush, ($cx - 28), ($wordTop + 112), 56, 2)
  $dividerBrush.Dispose()

  Draw-CenteredText -G $g -Text 'Zadaci, kuća i trening — na jednom mestu.' -Family $script:SansFamily -FontSizePx 30 -Cx $cx -Cy 462 -Color (Get-Color $script:HexCream 205)
  Draw-CenteredText -G $g -Text 'doit-app.vercel.app' -Family $script:SansFamily -FontSizePx 17 -Cx $cx -Cy 574 -Color (Get-Color $script:HexAccent 190)

  $g.Dispose()
  Save-Bitmap -Bitmap $bmp -RelativePath $RelativePath
  $bmp.Dispose()
}

function Save-SplashImage {
  param([string]$RelativePath, [int]$Width, [int]$Height)
  $bmp = New-CanvasBitmap -Width $Width -Height $Height -Opaque $true
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Initialize-Graphics -G $g
  $bgBrush = New-Object System.Drawing.SolidBrush((Get-Color $script:HexBg))
  $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)
  $bgBrush.Dispose()

  $minDim = [Math]::Min($Width, $Height)
  $cx = [single]($Width / 2)
  $tileSize = [single]($minDim * 0.22)
  $tileCy = [single]($Height * 0.43)
  Draw-BrandTile -G $g -Cx $cx -Cy $tileCy -Size $tileSize

  $wordHeight = $tileSize * 0.40
  $wordTop = $tileCy + ($tileSize / 2) + ($tileSize * 0.20)
  Draw-Wordmark -G $g -Cx $cx -Top $wordTop -Height $wordHeight

  if ($minDim -ge 480) {
    $tagSize = [single]($minDim * 0.036)
    $tagCy = $wordTop + $wordHeight + ($tagSize * 1.9)
    Draw-CenteredText -G $g -Text 'Zadaci, kuća i trening — na jednom mestu.' -Family $script:SansFamily -FontSizePx $tagSize -Cx $cx -Cy $tagCy -Color (Get-Color $script:HexCream 175)
  }

  $g.Dispose()
  Save-Bitmap -Bitmap $bmp -RelativePath $RelativePath
  $bmp.Dispose()
}

function Write-Utf8NoBom {
  param([string]$RelativePath, [string]$Content)
  $full = Join-Path $script:Root $RelativePath
  $dir = Split-Path -Parent $full
  if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $enc = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($full, $Content, $enc)
  Write-Host ("  xml  {0}" -f $RelativePath)
}

Write-Host 'DoIT brand assets -> generisanje...'

# ---------- Web ----------
Save-AppIcon -RelativePath 'public/icon-192.png' -Size 192 -Shape square -TileRatio 0.68 -Opaque $true
Save-AppIcon -RelativePath 'public/icon-512.png' -Size 512 -Shape square -TileRatio 0.68 -Opaque $true
Save-AppIcon -RelativePath 'public/apple-touch-icon.png' -Size 180 -Shape square -TileRatio 0.68 -Opaque $true
Save-AppIcon -RelativePath 'public/favicon-32x32.png' -Size 32 -Shape square -TileRatio 0.82 -Opaque $true
Save-AppIcon -RelativePath 'public/favicon-16x16.png' -Size 16 -Shape square -TileRatio 0.82 -Opaque $true
Save-OgImage

# ---------- Android mipmaps ----------
$densities = [ordered]@{
  'mdpi'    = 48
  'hdpi'    = 72
  'xhdpi'   = 96
  'xxhdpi'  = 144
  'xxxhdpi' = 192
}
$resAndroid = 'android/app/src/main/res'
foreach ($density in $densities.Keys) {
  $size = [int]$densities[$density]
  $fgSize = [int]($size * 2.25)
  Save-AppIcon -RelativePath "$resAndroid/mipmap-$density/ic_launcher.png" -Size $size -Shape square -TileRatio 0.68 -Opaque $true
  Save-AppIcon -RelativePath "$resAndroid/mipmap-$density/ic_launcher_round.png" -Size $size -Shape round -TileRatio 0.60 -Opaque $false
  Save-AppIcon -RelativePath "$resAndroid/mipmap-$density/ic_launcher_foreground.png" -Size $fgSize -Shape adaptive -TileRatio 0.52 -Opaque $false
}

# ---------- Android splash ----------
$splashes = @(
  @{ Path = "$resAndroid/drawable/splash.png";                W = 480;  H = 320 },
  @{ Path = "$resAndroid/drawable-land-mdpi/splash.png";       W = 480;  H = 320 },
  @{ Path = "$resAndroid/drawable-land-hdpi/splash.png";       W = 800;  H = 480 },
  @{ Path = "$resAndroid/drawable-land-xhdpi/splash.png";      W = 1280; H = 720 },
  @{ Path = "$resAndroid/drawable-land-xxhdpi/splash.png";     W = 1600; H = 960 },
  @{ Path = "$resAndroid/drawable-land-xxxhdpi/splash.png";    W = 1920; H = 1280 },
  @{ Path = "$resAndroid/drawable-port-mdpi/splash.png";       W = 320;  H = 480 },
  @{ Path = "$resAndroid/drawable-port-hdpi/splash.png";       W = 480;  H = 800 },
  @{ Path = "$resAndroid/drawable-port-xhdpi/splash.png";      W = 720;  H = 1280 },
  @{ Path = "$resAndroid/drawable-port-xxhdpi/splash.png";     W = 960;  H = 1600 },
  @{ Path = "$resAndroid/drawable-port-xxxhdpi/splash.png";    W = 1280; H = 1920 }
)
foreach ($s in $splashes) {
  Save-SplashImage -RelativePath $s.Path -Width $s.W -Height $s.H
}

# ---------- Android adaptive icon XML ----------
Write-Utf8NoBom -RelativePath "$resAndroid/values/ic_launcher_background.xml" -Content @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0B0A09</color>
</resources>
"@

Write-Utf8NoBom -RelativePath "$resAndroid/drawable/ic_launcher_background.xml" -Content @"
<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0B0A09"
        android:pathData="M0,0h108v108h-108z" />
</vector>
"@

# ---------- iOS ----------
Save-AppIcon -RelativePath 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png' -Size 1024 -Shape square -TileRatio 0.68 -Opaque $true
foreach ($name in @('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png')) {
  Save-SplashImage -RelativePath "ios/App/App/Assets.xcassets/Splash.imageset/$name" -Width 2732 -Height 2732
}

Write-Host 'Gotovo.'
