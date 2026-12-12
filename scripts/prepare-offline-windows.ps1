$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Temp = Join-Path $env:TEMP "rainyvid-offline-assets"
$BlenderVersion = "4.5.17"
$BlenderUrl = "https://download.blender.org/release/Blender4.5/blender-$BlenderVersion-windows-x64.zip"
$FfmpegUrl = "https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-10-15-30/ffmpeg-n9.1-34-g0cad0744d7-win64-gpl-9.1.zip"
$FfmpegSha256 = "6CF03DD7D3C6EF2A2F7FD75773C1A4103AF6F7CD24D1AF4F998E63B749907102"
$VcRedistUrl = "https://aka.ms/vs/17/release/vc_redist.x64.exe"

function Download-File([string]$Url, [string]$Path) {
  Write-Host "Downloading $Url"
  Invoke-WebRequest -Uri $Url -OutFile $Path -MaximumRedirection 10
  if (-not (Test-Path $Path) -or (Get-Item $Path).Length -lt 1MB) { throw "Download incomplete: $Url" }
}
function Require-File([string]$Path) { if (-not (Test-Path $Path)) { throw "Expected staged asset missing: $Path" } }

$PythonVersion = python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
if ($PythonVersion.Trim() -ne "3.11") { throw "Offline asset staging requires active Python 3.11; found $PythonVersion." }
New-Item -ItemType Directory -Force -Path $Assets, $Temp | Out-Null
$BlenderDir = Join-Path $Assets "blender"
$FfmpegDir = Join-Path $Assets "ffmpeg"
$RedistDir = Join-Path $Assets "redistributables"
New-Item -ItemType Directory -Force -Path $BlenderDir, $FfmpegDir, $RedistDir | Out-Null

$BlenderZip = Join-Path $Temp "blender-$BlenderVersion-windows-x64.zip"
$BlenderChecksum = Join-Path $Temp "blender-$BlenderVersion.sha256"
$FfmpegZip = Join-Path $Temp "ffmpeg-9.1-gpl-win64.zip"
$VcRedist = Join-Path $RedistDir "vc_redist.x64.exe"
Download-File $BlenderUrl $BlenderZip
Invoke-WebRequest -Uri "https://download.blender.org/release/Blender4.5/blender-$BlenderVersion.sha256" -OutFile $BlenderChecksum
$BlenderHashLine = Get-Content $BlenderChecksum | Where-Object { $_ -match [regex]::Escape((Split-Path $BlenderZip -Leaf)) } | Select-Object -First 1
if (-not $BlenderHashLine) { throw "Blender SHA256 manifest does not contain the downloaded Windows archive." }
if ($BlenderHashLine -notmatch "([A-Fa-f0-9]{64})") { throw "Blender SHA256 manifest has no valid digest." }
$ExpectedBlenderHash = $Matches[1].ToUpperInvariant()
$ActualBlenderHash = (Get-FileHash $BlenderZip -Algorithm SHA256).Hash
if ($ActualBlenderHash -ne $ExpectedBlenderHash) { throw "Blender $BlenderVersion archive checksum mismatch." }

Download-File $FfmpegUrl $FfmpegZip
$DownloadedFfmpegHash = (Get-FileHash $FfmpegZip -Algorithm SHA256).Hash
if ($DownloadedFfmpegHash -ne $FfmpegSha256) { throw "FFmpeg 9.1 archive checksum mismatch." }
Download-File $VcRedistUrl $VcRedist
$VcSignature = Get-AuthenticodeSignature $VcRedist
if ($VcSignature.Status -ne "Valid" -or $VcSignature.SignerCertificate.Subject -notmatch "Microsoft") { throw "Microsoft VC++ runtime signature validation failed." }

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
"Blender $BlenderVersion source: https://download.blender.org/source/blender-$BlenderVersion.tar.xz" | Set-Content (Join-Path $BlenderDir "blender-source.txt")
Copy-Item $FfmpegExe.FullName $FfmpegDir -Force
Copy-Item $FfprobeExe.FullName $FfmpegDir -Force
& (Join-Path $FfmpegDir "ffmpeg.exe") -version 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-version.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -L 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-license.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -buildconf 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt")
$FfmpegBuildConf = Get-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt") -Raw
if ($FfmpegBuildConf -notmatch "--enable-gpl" -or $FfmpegBuildConf -notmatch "libx264") { throw "The selected FFmpeg build must include GPL and libx264 support." }
$FfmpegReadme = Get-ChildItem $FfmpegExtract -Filter "README.txt" -Recurse -File | Select-Object -First 1
if ($FfmpegReadme) { Copy-Item $FfmpegReadme.FullName $FfmpegDir -Force }
@("FFmpeg 9.1 source: https://github.com/FFmpeg/FFmpeg/commit/74e4393595","FFmpeg-Builds Windows GPL release: https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-10-15-30","libx264 source: https://code.videolan.org/videolan/x264","Archive SHA256: $FfmpegSha256") | Set-Content (Join-Path $FfmpegDir "ffmpeg-source.txt")

# Sculta is shipped as a separate, pinned GPL-licensed CLI/WASM engine.
$ScultaVersion = "0.4.6"
$ScultaRevision = "c2d1aa94b5be42c4445678d0114efd30eaaed51a"
$ScultaDir = Join-Path $Assets "sculta"
$ScultaExtract = Join-Path $Temp "sculta"
if (Test-Path $ScultaDir) { Remove-Item $ScultaDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $ScultaDir, $ScultaExtract | Out-Null
npm pack "sculta-3d@$ScultaVersion" --pack-destination $Temp
if ($LASTEXITCODE -ne 0) { throw "Could not download the pinned Sculta engine." }
tar.exe -xzf (Join-Path $Temp "sculta-3d-$ScultaVersion.tgz") -C $ScultaExtract
if ($LASTEXITCODE -ne 0) { throw "Could not extract Sculta." }
Copy-Item (Join-Path $ScultaExtract "package") (Join-Path $ScultaDir "engine") -Recurse -Force
$ScultaPackage = Get-Content (Join-Path $ScultaDir "engine/package.json") -Raw | ConvertFrom-Json
if ($ScultaPackage.version -ne $ScultaVersion) { throw "Sculta version mismatch." }
$ScultaSource = Join-Path $ScultaDir "sculta-source-$ScultaRevision.tar.gz"
$ScultaSourceUrl = "https://github.com/wrong-nebula/sculta/archive/$ScultaRevision.tar.gz"
Invoke-WebRequest -Uri $ScultaSourceUrl -OutFile $ScultaSource -MaximumRedirection 10
if (-not (Test-Path $ScultaSource) -or (Get-Item $ScultaSource).Length -lt 100KB) { throw "Sculta corresponding source archive was not downloaded." }
@("Sculta $ScultaVersion", "GPL-3.0-or-later; license: engine/LICENSE", "Source revision: $ScultaRevision", "Corresponding source: $ScultaSourceUrl", "Source archive SHA256: $((Get-FileHash $ScultaSource -Algorithm SHA256).Hash)", "Build instructions are in the source archive README.md and Cargo.toml.") | Set-Content (Join-Path $ScultaDir "SOURCE-NOTICE.txt")
node (Join-Path $ScultaDir "engine/bin/sculta.mjs") --version
if ($LASTEXITCODE -ne 0) { throw "Sculta CLI failed its startup check." }

# OpenAI's official Windows tunnel client. Authentication is configured locally by the user.
$TunnelVersion = "v0.0.23"
$TunnelBase = "https://github.com/openai/tunnel-client/releases/download/$TunnelVersion"
$TunnelZip = Join-Path $Temp "tunnel-client-$TunnelVersion-windows-amd64.zip"
$TunnelLicenses = Join-Path $Temp "tunnel-client-$TunnelVersion-windows-amd64-licenses.txt"
$TunnelDir = Join-Path $Assets "mcp-tunnel"
if (Test-Path $TunnelDir) { Remove-Item $TunnelDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $TunnelDir | Out-Null
Download-File "$TunnelBase/tunnel-client-$TunnelVersion-windows-amd64.zip" $TunnelZip
Invoke-WebRequest -Uri "$TunnelBase/tunnel-client-$TunnelVersion-windows-amd64-licenses.txt" -OutFile $TunnelLicenses
if ((Get-FileHash $TunnelZip -Algorithm SHA256).Hash -ne "9A6916C05318EC1ECA4CAEB2B1706E6F888560476633784AA93B887519BC5E36") { throw "Tunnel client archive checksum mismatch." }
if ((Get-FileHash $TunnelLicenses -Algorithm SHA256).Hash -ne "31EE210AADB46DDA61ECB4357CB0E74EE0B57C9975A8734BD0F0B946130CDFD6") { throw "Tunnel client license checksum mismatch." }
$TunnelExtract = Join-Path $Temp "mcp-tunnel"
Expand-Archive -Path $TunnelZip -DestinationPath $TunnelExtract -Force
$TunnelExe = Get-ChildItem $TunnelExtract -Filter "tunnel-client.exe" -Recurse -File | Select-Object -First 1
if (-not $TunnelExe) { throw "Official Windows tunnel-client executable is missing." }
Copy-Item (Join-Path $TunnelExe.Directory.FullName "*") $TunnelDir -Recurse -Force
Copy-Item $TunnelLicenses (Join-Path $TunnelDir "THIRD-PARTY-LICENSES.txt") -Force
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/openai/tunnel-client/v0.0.23/LICENSE" -OutFile (Join-Path $TunnelDir "LICENSE.txt")
@("OpenAI tunnel-client $TunnelVersion", "Release: https://github.com/openai/tunnel-client/releases/tag/$TunnelVersion", "Source: https://github.com/openai/tunnel-client/tree/$TunnelVersion") | Set-Content (Join-Path $TunnelDir "SOURCE-NOTICE.txt")
@'
@echo off
cd /d "%~dp0"
echo RAINYVID MCP endpoint: http://127.0.0.1:3210/mcp
tunnel-client.exe help quickstart
echo.
echo Follow the official instructions to configure your own tunnel ID and runtime key.
cmd /k
'@ | Set-Content -Encoding ascii (Join-Path $TunnelDir "RAINYVID-MCP-Setup.cmd")
& (Join-Path $TunnelDir "tunnel-client.exe") help quickstart
if ($LASTEXITCODE -ne 0) { throw "Official Windows tunnel-client startup failed." }

$LicenseDir = Join-Path $Assets "models/MODEL-LICENSES"
New-Item -ItemType Directory -Force -Path $LicenseDir | Out-Null
Copy-Item (Join-Path $Root "docs/OFFLINE_MODEL_LICENSES.md") (Join-Path $LicenseDir "README.md") -Force
Invoke-WebRequest -Uri "https://www.apache.org/licenses/LICENSE-2.0.txt" -OutFile (Join-Path $LicenseDir "Apache-2.0.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/SYSTRAN/faster-whisper/master/LICENSE" -OutFile (Join-Path $LicenseDir "MIT-faster-whisper.txt")
Invoke-WebRequest -Uri "https://www.mozilla.org/media/MPL/2.0/index.txt" -OutFile (Join-Path $LicenseDir "MPL-2.0.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/pytorch/pytorch/main/LICENSE" -OutFile (Join-Path $LicenseDir "PyTorch-BSD.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/savoirfairelinux/num2words/master/COPYING" -OutFile (Join-Path $LicenseDir "num2words-LGPL-2.1.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/blender/blender/v4.5.17/COPYING" -OutFile (Join-Path $LicenseDir "Blender-COPYING.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/blender/blender/v4.5.17/doc/license/GPL-license.txt" -OutFile (Join-Path $LicenseDir "Blender-GPLv2-or-later.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/FFmpeg/FFmpeg/74e4393595/COPYING.GPLv3" -OutFile (Join-Path $LicenseDir "FFmpeg-GPLv3.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/mirror/x264/master/COPYING" -OutFile (Join-Path $LicenseDir "x264-COPYING.txt")

python -m pip install -r (Join-Path $Root "scripts/offline-assets-requirements.txt")
python (Join-Path $Root "scripts/fetch-offline-models.py")
if ($LASTEXITCODE -ne 0) { throw "Model cache download failed." }

Require-File (Join-Path $BlenderDir "blender.exe")
Require-File (Join-Path $FfmpegDir "ffmpeg.exe")
Require-File (Join-Path $FfmpegDir "ffprobe.exe")
Require-File (Join-Path $RedistDir "vc_redist.x64.exe")
Require-File (Join-Path $LicenseDir "README.md")
Require-File (Join-Path $LicenseDir "MODEL-VERSIONS.txt")
if (Test-Path $Temp) { Remove-Item $Temp -Recurse -Force }
Write-Host "Offline release assets staged and verified. End-user PCs require no downloads." -ForegroundColor Green
