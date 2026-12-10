$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Temp = Join-Path $env:TEMP "rainyvid-offline-assets"
$BlenderVersion = "4.5.15"
$BlenderUrl = "https://download.blender.org/release/Blender4.5/blender-$BlenderVersion-windows-x64.zip"
$FfmpegUrl = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"

function Download-File([string]$Url, [string]$Path) {
  Write-Host "Downloading $Url"
  Invoke-WebRequest -Uri $Url -OutFile $Path -MaximumRedirection 10
  if (-not (Test-Path $Path) -or (Get-Item $Path).Length -lt 1MB) { throw "Download incomplete: $Url" }
}
function Require-File([string]$Path) { if (-not (Test-Path $Path)) { throw "Expected staged asset missing: $Path" } }

New-Item -ItemType Directory -Force -Path $Assets, $Temp | Out-Null
$BlenderDir = Join-Path $Assets "blender"
$FfmpegDir = Join-Path $Assets "ffmpeg"
New-Item -ItemType Directory -Force -Path $BlenderDir, $FfmpegDir | Out-Null
$BlenderZip = Join-Path $Temp "blender-$BlenderVersion-windows-x64.zip"
$FfmpegZip = Join-Path $Temp "ffmpeg-release-essentials.zip"
Download-File $BlenderUrl $BlenderZip
Download-File $FfmpegUrl $FfmpegZip

$BlenderExtract = Join-Path $Temp "blender"
$FfmpegExtract = Join-Path $Temp "ffmpeg"
if (Test-Path $BlenderExtract) { Remove-Item $BlenderExtract -Recurse -Force }
if (Test-Path $FfmpegExtract) { Remove-Item $FfmpegExtract -Recurse -Force }
Expand-Archive -Path $BlenderZip -DestinationPath $BlenderExtract -Force
Expand-Archive -Path $FfmpegZip -DestinationPath $FfmpegExtract -Force

$BlenderExe = Get-ChildItem $BlenderExtract -Filter "blender.exe" -Recurse -File | Select-Object -First 1
$FfmpegExe = Get-ChildItem $FfmpegExtract -Filter "ffmpeg.exe" -Recurse -File | Select-Object -First 1
$FfprobeExe = Get-ChildItem $FfmpegExtract -Filter "ffprobe.exe" -Recurse -File | Select-Object -First 1
if (-not $BlenderExe -or -not $FfmpegExe -or -not $FfprobeExe) { throw "Blender or FFmpeg archive layout changed; refusing partial offline staging." }
Copy-Item (Join-Path $BlenderExe.Directory.FullName "*") $BlenderDir -Recurse -Force
Copy-Item $FfmpegExe.FullName $FfmpegDir -Force
Copy-Item $FfprobeExe.FullName $FfmpegDir -Force

& (Join-Path $FfmpegDir "ffmpeg.exe") -version 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-version.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -L 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-license.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -buildconf 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt")
$BuildConf = Get-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt") -Raw
if ($BuildConf -notmatch "--enable-gpl" -or $BuildConf -notmatch "libx264") { throw "The selected FFmpeg build must include GPL and libx264 support for RAINYVID MP4 encoding." }

$LicenseDir = Join-Path $Assets "models/MODEL-LICENSES"
New-Item -ItemType Directory -Force -Path $LicenseDir | Out-Null
Copy-Item (Join-Path $Root "docs/OFFLINE_MODEL_LICENSES.md") (Join-Path $LicenseDir "README.md") -Force

py -3.11 -m pip install -r (Join-Path $Root "scripts/offline-assets-requirements.txt")
py -3.11 (Join-Path $Root "scripts/fetch-offline-models.py")
if ($LASTEXITCODE -ne 0) { throw "Model cache download failed." }

Require-File (Join-Path $BlenderDir "blender.exe")
Require-File (Join-Path $FfmpegDir "ffmpeg.exe")
Require-File (Join-Path $FfmpegDir "ffprobe.exe")
Require-File (Join-Path $LicenseDir "README.md")
Write-Host "Offline release assets staged successfully. End-user PCs require no downloads." -ForegroundColor Green
