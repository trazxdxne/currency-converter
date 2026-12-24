<#
.SYNOPSIS
    Builds Currency Converter and records a fresh demo GIF using Playwright Chromium and ffmpeg.

.DESCRIPTION
    Verifies that required dependencies (node, ffmpeg) are available, builds the extension into
    dist/ via npm run build, and executes scripts/record-demo.mjs to produce assets/demo.gif.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\generate-demo.ps1
#>

[CmdletBinding()]
param(
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "==> Currency Converter Demo Generator" -ForegroundColor Cyan
Write-Host "    Repository root: $RepoRoot" -ForegroundColor DarkGray

if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js was not found in PATH."
    exit 1
}
if (-not (Get-Command "ffmpeg" -ErrorAction SilentlyContinue)) {
    Write-Error "ffmpeg was not found in PATH."
    exit 1
}

if (-not $SkipBuild) {
    Write-Host "`n==> Building extension (npm run build)..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Error "npm run build failed with exit code $LASTEXITCODE."
        exit $LASTEXITCODE
    }
}

Write-Host "`n==> Recording demo GIF via Playwright Chromium..." -ForegroundColor Cyan
node "scripts/record-demo.mjs"
if ($LASTEXITCODE -ne 0) {
    Write-Error "Demo recording failed with exit code $LASTEXITCODE."
    exit $LASTEXITCODE
}

$outputPath = Join-Path $RepoRoot "assets\demo.gif"
if (Test-Path $outputPath) {
    $fileItem = Get-Item $outputPath
    $sizeKb = [math]::Round($fileItem.Length / 1KB, 1)
    $sizeMb = [math]::Round($fileItem.Length / 1MB, 2)
    Write-Host "`n[OK] Successfully generated demo GIF!" -ForegroundColor Green
    Write-Host "    Output: $outputPath" -ForegroundColor Green
    Write-Host "    Size  : $sizeKb KB / $sizeMb MB" -ForegroundColor DarkGray
} else {
    Write-Warning "Recording finished, but output file was not found at $outputPath."
}
