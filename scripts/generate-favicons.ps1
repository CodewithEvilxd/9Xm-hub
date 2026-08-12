param(
    [Parameter(Mandatory=$true)][string]$InputImage,
    [string]$Tenant = "9xm"
)

# Resolve repo root (script is in ./scripts)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$outputDir = Join-Path $repoRoot "public\tenants\$Tenant"

if (!(Test-Path $InputImage)) {
    Write-Error "Input image not found: $InputImage"
    exit 1
}

if (!(Test-Path $outputDir)) {
    Write-Error "Output directory not found: $outputDir"
    exit 1
}

# Requires ImageMagick (magick)
Write-Host "Generating favicons from $InputImage into $outputDir"

# Backup existing favicon files
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDir = Join-Path $outputDir "backup-$timestamp"
Write-Host "Creating backup (if any) at $backupDir"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

$candidates = @(
    "favicon.ico",
    "favicon-16x16.png",
    "favicon-32x32.png",
    "apple-touch-icon.png",
    "android-chrome-192x192.png",
    "android-chrome-512x512.png"
)

foreach ($file in $candidates) {
    $path = Join-Path $outputDir $file
    if (Test-Path $path) {
        Copy-Item -Force $path -Destination $backupDir
    }
}

# Generate new images
$magick = Get-Command magick -ErrorAction SilentlyContinue
if ($magick) {
    magick convert "$InputImage" -resize 16x16^> "$outputDir\favicon-16x16.png"
    magick convert "$InputImage" -resize 32x32^> "$outputDir\favicon-32x32.png"
    magick convert "$InputImage" -resize 180x180^> "$outputDir\apple-touch-icon.png"
    magick convert "$InputImage" -resize 192x192^> "$outputDir\android-chrome-192x192.png"
    magick convert "$InputImage" -resize 512x512^> "$outputDir\android-chrome-512x512.png"

    # Create multi-size ICO (16 + 32)
    magick convert "$outputDir\favicon-16x16.png" "$outputDir\favicon-32x32.png" "$outputDir\favicon.ico"
    Write-Host "Done. Files written to $outputDir (backup in $backupDir)"
} else {
    Write-Host "ImageMagick not found — falling back to .NET resizing"
    Add-Type -AssemblyName System.Drawing
    function Resize-Save([string]$src, [int]$w, [int]$h, [string]$dst) {
        $img = [System.Drawing.Image]::FromFile($src)
        $bmp = New-Object System.Drawing.Bitmap $w, $h
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($img, 0, 0, $w, $h)
        $img.Dispose()
        $g.Dispose()
        $bmp.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png)
        $bmp.Dispose()
    }

    Resize-Save $InputImage 16 16 "$outputDir\favicon-16x16.png"
    Resize-Save $InputImage 32 32 "$outputDir\favicon-32x32.png"
    Resize-Save $InputImage 180 180 "$outputDir\apple-touch-icon.png"
    Resize-Save $InputImage 192 192 "$outputDir\android-chrome-192x192.png"
    Resize-Save $InputImage 512 512 "$outputDir\android-chrome-512x512.png"

    # Create a single-size ICO from 32x32 PNG
    $bmp32 = [System.Drawing.Bitmap]::FromFile("$outputDir\favicon-32x32.png")
    $hIcon = $bmp32.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($hIcon)
    $fs = [System.IO.File]::OpenWrite("$outputDir\favicon.ico")
    $icon.Save($fs)
    $fs.Close()
    $icon.Dispose()
    [System.Drawing.Image]::FromHbitmap($hIcon) | ForEach-Object { $_.Dispose() } 2>$null
    $bmp32.Dispose()

    Write-Host "Done. Files written to $outputDir (backup in $backupDir) — used .NET fallback"
}
