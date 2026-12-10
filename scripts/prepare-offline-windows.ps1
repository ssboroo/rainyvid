$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Temp = Join-Path $env:TEMP "rainyvid-offline-assets"
$BlenderVersion = "4.5.17"
$BlenderUrl = "https://download.blender.org/release/Blender4.5/blender-$BlenderVersion-windows-x64.zip"
$FfmpegUrl = "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip"
$FfmpegSha256 = "B9BBBB3ACECE000CBEEC994F856649354E52C773807841E78908374B24D658FD"
$EspeakUrl = "https://github.com/espeak-ng/espeak-ng/releases/download/1.52.0/espeak-ng.msi"
$EspeakSha256 = "7F673C709EA5DD579D3B5EBB98688CC575328A6AB7438D2BC405B88CEDAEAFB"
$VcRedistUrl = "https://aka.ms/vs/17/release/vc_redist.x64.exe"

function Download-File([string]$Url, [string]$Path) {
  Write-Host "Downloading $Url"
  Invoke-WebRequest -Uri $Url -OutFile $Path -MaximumRedirection 10
  if (-not (Test-Path $Path) -or (Get-Item $Path).Length -lt 1MB) { throw "Download incomplete: $Url" }
}
function Require-File([string]$Path) { if (-not (Test-Path $Path)) { throw "Expected staged asset missing: $Path" } }

New-Item -ItemType Directory -Force -Path $Assets, $Temp | Out-Null
$BlenderDir = Join-Path $Assets "blender"
$FfmpegDir = Join-Path $Assets "ffmpeg"
$EspeakDir = Join-Path $Assets "espeak-ng"
$RedistDir = Join-Path $Assets "redistributables"
New-Item -ItemType Directory -Force -Path $BlenderDir, $FfmpegDir, $EspeakDir, $RedistDir | Out-Null
$BlenderZip = Join-Path $Temp "blender-$BlenderVersion-windows-x64.zip"
$BlenderChecksum = Join-Path $Temp "blender-$BlenderVersion.sha256"
$FfmpegZip = Join-Path $Temp "ffmpeg-9.1-essentials_build.zip"
$EspeakMsi = Join-Path $Temp "espeak-ng-1.52.0-x64.msi"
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
Download-File $EspeakUrl $EspeakMsi
$EspeakHash = (Get-FileHash $EspeakMsi -Algorithm SHA256).Hash
if ($EspeakHash -ne $EspeakSha256) { throw "eSpeak NG MSI checksum mismatch." }
Download-File $VcRedistUrl $VcRedist
$VcSignature = Get-AuthenticodeSignature $VcRedist
if ($VcSignature.Status -ne "Valid" -or $VcSignature.SignerCertificate.Subject -notmatch "Microsoft") { throw "Microsoft VC++ runtime signature validation failed." }

$BlenderExtract = Join-Path $Temp "blender"
$FfmpegExtract = Join-Path $Temp "ffmpeg"
$EspeakExtract = Join-Path $Temp "espeak-ng"
if (Test-Path $EspeakExtract) { Remove-Item $EspeakExtract -Recurse -Force }
if (Test-Path $BlenderExtract) { Remove-Item $BlenderExtract -Recurse -Force }
if (Test-Path $FfmpegExtract) { Remove-Item $FfmpegExtract -Recurse -Force }
Expand-Archive -Path $BlenderZip -DestinationPath $BlenderExtract -Force
$ExpandEspeak = New-Item -ItemType Directory -Force -Path $EspeakExtract
$MsiArgs = @("/a", "`"$EspeakMsi`"", "/qn", "TARGETDIR=`"$EspeakExtract`"")
$Msi = Start-Process -FilePath "msiexec.exe" -ArgumentList $MsiArgs -Wait -PassThru
if ($Msi.ExitCode -ne 0) { throw "Could not extract eSpeak NG MSI: $($Msi.ExitCode)" }
Expand-Archive -Path $FfmpegZip -DestinationPath $FfmpegExtract -Force

$BlenderExe = Get-ChildItem $BlenderExtract -Filter "blender.exe" -Recurse -File | Select-Object -First 1
$FfmpegExe = Get-ChildItem $FfmpegExtract -Filter "ffmpeg.exe" -Recurse -File | Select-Object -First 1
$FfprobeExe = Get-ChildItem $FfmpegExtract -Filter "ffprobe.exe" -Recurse -File | Select-Object -First 1
$EspeakExe = Get-ChildItem $EspeakExtract -Filter "espeak-ng.exe" -Recurse -File | Select-Object -First 1
$EspeakLib = Get-ChildItem $EspeakExtract -Filter "libespeak-ng.dll" -Recurse -File | Select-Object -First 1
$EspeakData = Get-ChildItem $EspeakExtract -Directory -Filter "espeak-ng-data" -Recurse | Select-Object -First 1
if (-not $BlenderExe -or -not $FfmpegExe -or -not $FfprobeExe -or -not $EspeakExe -or -not $EspeakLib -or -not $EspeakData) { throw "Blender, FFmpeg or eSpeak NG archive layout changed; refusing partial offline staging." }
Copy-Item (Join-Path $BlenderExe.Directory.FullName "*") $BlenderDir -Recurse -Force
"Blender $BlenderVersion source: https://download.blender.org/source/blender-$BlenderVersion.tar.xz" | Set-Content (Join-Path $BlenderDir "blender-source.txt")
Copy-Item $FfmpegExe.FullName $FfmpegDir -Force
Copy-Item $FfprobeExe.FullName $FfmpegDir -Force
Copy-Item (Join-Path $EspeakExe.Directory.FullName "*") $EspeakDir -Recurse -Force
Copy-Item $EspeakLib.FullName $EspeakDir -Force
if (-not (Test-Path (Join-Path $EspeakDir "espeak-ng-data"))) { Copy-Item $EspeakData.FullName $EspeakDir -Recurse -Force }

& (Join-Path $FfmpegDir "ffmpeg.exe") -version 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-version.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -L 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-license.txt")
& (Join-Path $FfmpegDir "ffmpeg.exe") -buildconf 2>&1 | Set-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt")
$FfmpegReadme = Get-ChildItem $FfmpegExtract -Filter "README.txt" -Recurse -File | Select-Object -First 1
if ($FfmpegReadme) { Copy-Item $FfmpegReadme.FullName $FfmpegDir -Force }
@("FFmpeg 9.1 source: https://github.com/FFmpeg/FFmpeg/commit/74e4393595","Gyan Windows GPLv3 build scripts: https://github.com/GyanD/codexffmpeg","libx264 source: https://code.videolan.org/videolan/x264","Archive SHA256: $FfmpegSha256") | Set-Content (Join-Path $FfmpegDir "ffmpeg-source.txt")
$BuildConf = Get-Content (Join-Path $FfmpegDir "ffmpeg-buildconf.txt") -Raw
if ($BuildConf -notmatch "--enable-gpl" -or $BuildConf -notmatch "libx264") { throw "The selected FFmpeg build must include GPL and libx264 support for RAINYVID MP4 encoding." }

$LicenseDir = Join-Path $Assets "models/MODEL-LICENSES"
New-Item -ItemType Directory -Force -Path $LicenseDir | Out-Null
Copy-Item (Join-Path $Root "docs/OFFLINE_MODEL_LICENSES.md") (Join-Path $LicenseDir "README.md") -Force
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/espeak-ng/espeak-ng/1.52.0/COPYING" -OutFile (Join-Path $LicenseDir "eSpeak-NG-COPYING.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/espeak-ng/espeak-ng/1.52.0/COPYING.APACHE" -OutFile (Join-Path $LicenseDir "eSpeak-NG-COPYING.APACHE.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/espeak-ng/espeak-ng/1.52.0/COPYING.BSD2" -OutFile (Join-Path $LicenseDir "eSpeak-NG-COPYING.BSD2.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/espeak-ng/espeak-ng/1.52.0/COPYING.UCD" -OutFile (Join-Path $LicenseDir "eSpeak-NG-COPYING.UCD.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/blender/blender/v4.5.17/COPYING" -OutFile (Join-Path $LicenseDir "Blender-COPYING.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/blender/blender/v4.5.17/doc/license/GPL-license.txt" -OutFile (Join-Path $LicenseDir "Blender-GPLv2-or-later.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/FFmpeg/FFmpeg/74e4393595/COPYING.GPLv3" -OutFile (Join-Path $LicenseDir "FFmpeg-GPLv3.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/mirror/x264/master/COPYING" -OutFile (Join-Path $LicenseDir "x264-COPYING.txt")
Invoke-WebRequest -Uri "https://www.apache.org/licenses/LICENSE-2.0.txt" -OutFile (Join-Path $LicenseDir "Apache-2.0.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/SYSTRAN/faster-whisper/master/LICENSE" -OutFile (Join-Path $LicenseDir "MIT-faster-whisper.txt")
Invoke-WebRequest -Uri "https://www.mozilla.org/media/MPL/2.0/index.txt" -OutFile (Join-Path $LicenseDir "MPL-2.0.txt")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/pytorch/pytorch/main/LICENSE" -OutFile (Join-Path $LicenseDir "PyTorch-BSD.txt")

$PythonVersion = python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
if ($PythonVersion.Trim() -ne "3.11") { throw "Offline asset staging requires active Python 3.11; found $PythonVersion." }
python -m pip install -r (Join-Path $Root "scripts/offline-assets-requirements.txt")
python (Join-Path $Root "scripts/fetch-offline-models.py")
if ($LASTEXITCODE -ne 0) { throw "Model cache download failed." }

Require-File (Join-Path $BlenderDir "blender.exe")
Require-File (Join-Path $FfmpegDir "ffmpeg.exe")
Require-File (Join-Path $FfmpegDir "ffprobe.exe")
Require-File (Join-Path $EspeakDir "espeak-ng.exe")
Require-File (Join-Path $EspeakDir "libespeak-ng.dll")
Require-File (Join-Path $RedistDir "vc_redist.x64.exe")
Require-File (Join-Path $LicenseDir "README.md")
if (Test-Path $Temp) { Remove-Item $Temp -Recurse -Force }
Write-Host "Offline release assets staged successfully. End-user PCs require no downloads." -ForegroundColor Green
