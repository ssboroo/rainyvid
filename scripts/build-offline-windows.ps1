$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Runtime = Join-Path $Root "offline-runtime"
$Python = (Get-Command python -ErrorAction Stop).Source

function Require-Path([string]$Path, [string]$Description) {
  if (-not (Test-Path $Path)) { throw "Offline bundle missing $Description at $Path. Stage it before building; installer must not fetch anything on the user's PC." }
}
Write-Host "RAINYVID FULL OFFLINE WINDOWS BUILD" -ForegroundColor Cyan
$PythonVersion = & $Python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
if ($PythonVersion.Trim() -ne "3.11") { throw "Build requires active Python 3.11; found $PythonVersion." }
# Build each worker in its own venv; never share or pollute Python site-packages.
$VenvRoot = Join-Path $Root "build/venvs"
$RendererPy = Join-Path $VenvRoot "renderer/Scripts/python.exe"
$SpeechPy = Join-Path $VenvRoot "speech/Scripts/python.exe"
if (Test-Path $VenvRoot) { Remove-Item $VenvRoot -Recurse -Force }
New-Item -ItemType Directory -Force -Path $VenvRoot | Out-Null
& $Python -m venv (Join-Path $VenvRoot "renderer")
if ($LASTEXITCODE -ne 0) { throw "Could not create renderer virtual environment." }
& $Python -m venv (Join-Path $VenvRoot "speech")
if ($LASTEXITCODE -ne 0) { throw "Could not create speech virtual environment." }
function Invoke-Venv([string]$Python, [string[]]$Arguments) {
  & $Python @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Isolated Python command failed: $Arguments" }
}

Require-Path (Join-Path $Assets "blender/blender.exe") "portable Blender"
Require-Path (Join-Path $Assets "ffmpeg/ffmpeg.exe") "FFmpeg"
Require-Path (Join-Path $Assets "redistributables/vc_redist.x64.exe") "bundled Microsoft VC++ runtime"
Require-Path (Join-Path $Assets "sculta/engine/bin/sculta.mjs") "Sculta CLI"
Require-Path (Join-Path $Assets "sculta/engine/wasm/sculta.wasm") "Sculta WASM engine"
Require-Path (Join-Path $Assets "mcp-tunnel/tunnel-client.exe") "official MCP tunnel client"
Require-Path (Join-Path $Assets "sculta/SOURCE-NOTICE.txt") "Sculta source notice"
Require-Path (Join-Path $Assets "models/huggingface/hub") "Hugging Face hub model cache"
Require-Path (Join-Path $Assets "models/MODEL-LICENSES/README.md") "model license and attribution inventory"
Require-Path (Join-Path $Assets "models/MODEL-LICENSES/MODEL-VERSIONS.txt") "model snapshot revision manifest"

$RequiredModels = @("Bokhbat", "hexgrad", "Systran")
$CacheFiles = Get-ChildItem (Join-Path $Assets "models/huggingface/hub") -Recurse -File -ErrorAction SilentlyContinue
foreach ($model in $RequiredModels) {
  if (-not ($CacheFiles | Where-Object { $_.FullName -match [regex]::Escape($model) })) {
    throw "Required offline model cache not found for $model. Refusing to build an installer that downloads weights at first launch."
  }
}

$RuntimeDirs = @("renderer", "speech", "blender", "ffmpeg", "redistributables", "models", "sculta", "mcp-tunnel")
if (Test-Path $Runtime) { foreach ($dir in $RuntimeDirs) { $old = Join-Path $Runtime $dir; if (Test-Path $old) { Remove-Item $old -Recurse -Force } } }
foreach ($dir in $RuntimeDirs) { New-Item -ItemType Directory -Force -Path (Join-Path $Runtime $dir) | Out-Null }

# CPU procedural renderer: Python 3.11.
Invoke-Venv $RendererPy @("-m", "pip", "install", "--upgrade", "pip")
Invoke-Venv $RendererPy @("-m", "pip", "install", "-r", (Join-Path $Root "scripts/desktop-renderer-requirements.txt"))
Invoke-Venv $RendererPy @("-m", "pip", "check")
Invoke-Venv $RendererPy @("-m", "PyInstaller", "--noconfirm", "--clean", "--onedir", "--name", "RAINYVID-Renderer", "--distpath", (Join-Path $Root "dist/renderer"), "--workpath", (Join-Path $Root "build/renderer"), "--specpath", (Join-Path $Root "build/spec/renderer"), "--paths", (Join-Path $Root "inference/code-renderer"), "--collect-all", "uvicorn", "--collect-all", "fastapi", "--collect-all", "PIL", "--collect-all", "numpy", "--add-data", ((Join-Path $Root "inference/code-renderer/blender_scene.py") + ";."), (Join-Path $Root "inference/code-renderer/desktop_entry.py"))
Copy-Item (Join-Path $Root "dist/renderer/RAINYVID-Renderer") (Join-Path $Runtime "renderer/RAINYVID-Renderer") -Recurse -Force

# Mongolian VITS, Kokoro and Whisper: isolated Python 3.11 runtime.
Invoke-Venv $SpeechPy @("-m", "pip", "install", "--upgrade", "pip")
Invoke-Venv $SpeechPy @("-m", "pip", "install", "--extra-index-url", "https://download.pytorch.org/whl/cpu", "-r", (Join-Path $Root "scripts/desktop-speech-requirements.txt"))
Invoke-Venv $SpeechPy @("-m", "pip", "install", "--no-deps", "kokoro==0.9.4")
Invoke-Venv $SpeechPy @("-m", "pip", "install", "pip-licenses>=5,<6")
Invoke-Venv $SpeechPy @("-m", "pip", "check")
Invoke-Venv $SpeechPy @("-m", "PyInstaller", "--noconfirm", "--clean", "--onedir", "--name", "RAINYVID-Speech", "--distpath", (Join-Path $Root "dist/speech"), "--workpath", (Join-Path $Root "build/speech"), "--specpath", (Join-Path $Root "build/spec/speech"), "--paths", (Join-Path $Root "inference/speech"), "--collect-all", "uvicorn", "--collect-all", "fastapi", "--collect-all", "torch", "--collect-all", "torchaudio", "--collect-all", "TTS", "--collect-all", "trainer", "--collect-all", "coqpit", "--collect-all", "inflect", "--collect-all", "gruut", "--collect-all", "gruut_ipa", "--collect-all", "jamo", "--collect-all", "kokoro", "--collect-all", "misaki", "--collect-all", "spacy", "--collect-all", "en_core_web_sm", "--copy-metadata", "en-core-web-sm", "--collect-all", "num2words", "--collect-all", "jieba", "--collect-all", "pypinyin", "--collect-all", "pypinyin_dict", "--collect-all", "cn2an", "--collect-all", "huggingface_hub", "--collect-all", "faster_whisper", "--collect-all", "ctranslate2", "--collect-all", "soundfile", "--collect-all", "librosa", "--collect-all", "transformers", "--collect-all", "tokenizers", "--collect-all", "scipy", "--collect-all", "rapidfuzz", "--collect-all", "pydantic", "--collect-all", "multipart", (Join-Path $Root "inference/speech/desktop_entry.py"))
Copy-Item (Join-Path $Root "dist/speech/RAINYVID-Speech") (Join-Path $Runtime "speech/RAINYVID-Speech") -Recurse -Force

Copy-Item (Join-Path $Assets "blender/*") (Join-Path $Runtime "blender") -Recurse -Force
Copy-Item (Join-Path $Assets "ffmpeg/*") (Join-Path $Runtime "ffmpeg") -Recurse -Force
Copy-Item (Join-Path $Assets "redistributables/*") (Join-Path $Runtime "redistributables") -Recurse -Force
Copy-Item (Join-Path $Assets "mcp-tunnel/*") (Join-Path $Runtime "mcp-tunnel") -Recurse -Force
Copy-Item (Join-Path $Assets "sculta/*") (Join-Path $Runtime "sculta") -Recurse -Force
Copy-Item (Join-Path $Assets "models/*") (Join-Path $Runtime "models") -Recurse -Force
$LicenseReport = Join-Path $Runtime "models/MODEL-LICENSES/python-speech-licenses.md"
& $SpeechPy -m piplicenses --format=markdown --with-urls | Set-Content -Encoding utf8 $LicenseReport
if ($LASTEXITCODE -ne 0) { throw "Could not generate Python third-party license report." }

foreach ($required in @(
  (Join-Path $Runtime "renderer/RAINYVID-Renderer/RAINYVID-Renderer.exe"),
  (Join-Path $Runtime "speech/RAINYVID-Speech/RAINYVID-Speech.exe"),
  (Join-Path $Runtime "blender/blender.exe"),
  (Join-Path $Runtime "ffmpeg/ffmpeg.exe"),
    (Join-Path $Runtime "ffmpeg/ffprobe.exe"),
  (Join-Path $Runtime "redistributables/vc_redist.x64.exe"),
  (Join-Path $Runtime "models/MODEL-LICENSES/README.md"),
  (Join-Path $Runtime "models/MODEL-LICENSES/MODEL-VERSIONS.txt"),
  (Join-Path $Runtime "models/MODEL-LICENSES/python-speech-licenses.md")
)) { Require-Path $required "packaged runtime executable" }

Require-Path (Join-Path $Runtime "models/MODEL-LICENSES/MODEL-VERSIONS.txt") "packaged model revision manifest"

# Free duplicated model and Python build data before installer compression.
foreach ($dir in @("blender", "ffmpeg", "redistributables", "models", "sculta", "mcp-tunnel")) {
  $staged = Join-Path $Assets $dir
  if (Test-Path $staged) { Remove-Item $staged -Recurse -Force }
}
if (Test-Path (Join-Path $Root "build")) { Remove-Item (Join-Path $Root "build") -Recurse -Force }
if (Test-Path (Join-Path $Root "dist")) { Remove-Item (Join-Path $Root "dist") -Recurse -Force }
$PipCache = Join-Path $env:LOCALAPPDATA "pip/Cache"
if (Test-Path $PipCache) { Remove-Item $PipCache -Recurse -Force }

Write-Host "Offline runtime staged. Packaging Electron application..." -ForegroundColor Green
$ReleaseDir = Join-Path $Root "release"
$UnpackedApp = Join-Path $ReleaseDir "win-unpacked"
if (Test-Path $UnpackedApp) { Remove-Item $UnpackedApp -Recurse -Force }
Push-Location $Root
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Next.js build failed." }
  # electron-builder only prepares the unpacked app. Inno Setup owns the
  # large offline payload because the legacy NSIS toolchain truncates >2 GiB.
  npx electron-builder --win --dir --publish never
  if ($LASTEXITCODE -ne 0) { throw "Electron application packaging failed." }
} finally { Pop-Location }
if (-not (Test-Path (Join-Path $UnpackedApp "RAINYVID.exe"))) { throw "Electron win-unpacked application was not created." }
Require-Path (Join-Path $UnpackedApp "resources/web/node_modules/next/package.json") "Next.js standalone dependencies"
$ISCCPath = $null
$ISCCSearchRoots = @(
  (Join-Path $env:ProgramFiles 'Inno Setup 6'),
  (Join-Path $env:ProgramFiles 'Inno Setup 7'),
  (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6'),
  (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 7'),
  (Join-Path $env:ChocolateyInstall 'lib/innosetup/tools')
) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }

# Prefer the standard Chocolatey install locations, then search PATH.
foreach ($directory in $ISCCSearchRoots) {
  $candidate = Join-Path -Path $directory -ChildPath 'ISCC.exe'
  if (Test-Path -LiteralPath $candidate -PathType Leaf) {
    $ISCCPath = (Get-Item -LiteralPath $candidate).FullName
    break
  }
}
if (-not $ISCCPath) {
  $command = Get-Command -Name 'ISCC.exe' -CommandType Application -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($command) {
    $ISCCPath = $command.Path
    if (-not $ISCCPath) { $ISCCPath = $command.Source }
  }
}
if ([string]::IsNullOrWhiteSpace($ISCCPath) -or
    -not (Test-Path -LiteralPath $ISCCPath -PathType Leaf)) {
  throw "Inno Setup compiler ISCC.exe was not found. Searched: $($ISCCSearchRoots -join '; ') and PATH."
}
$ISCCPath = (Get-Item -LiteralPath $ISCCPath).FullName
$IssScript = Join-Path $Root 'installer/RAINYVID.iss'
if (-not (Test-Path -LiteralPath $IssScript -PathType Leaf)) {
  throw "Inno Setup script not found: $IssScript"
}
Write-Host "Resolved ISCC executable: [$ISCCPath]" -ForegroundColor Green
Write-Host "Compiling installer script: [$IssScript]" -ForegroundColor Green
& $ISCCPath $IssScript
if ($LASTEXITCODE -ne 0) { throw "Inno Setup compilation failed with exit code $LASTEXITCODE." }
$Setup = Join-Path $ReleaseDir "RAINYVID_Setup.exe"
if (-not (Test-Path $Setup)) { throw "Inno Setup did not produce RAINYVID_Setup.exe." }
$Slices = @(Get-ChildItem $ReleaseDir -Filter "RAINYVID_Setup-*.bin" -File)
if (-not $Slices) { throw "Expected Inno Setup data slice RAINYVID_Setup-1.bin was not created." }
$PayloadBytes = (Get-ChildItem $UnpackedApp -Recurse -File | Measure-Object -Property Length -Sum).Sum
$SliceBytes = ($Slices | Measure-Object -Property Length -Sum).Sum
if ($SliceBytes -lt ($PayloadBytes * 0.50)) { throw "Installer data slices are unexpectedly small ($SliceBytes bytes for $PayloadBytes bytes of staged app data)." }
Write-Host ("Offline installer created: {0:N2} GB across {1} data slice(s)." -f (($SliceBytes + (Get-Item $Setup).Length) / 1GB), $Slices.Count) -ForegroundColor Green
Write-Host "Keep RAINYVID_Setup.exe and every RAINYVID_Setup-*.bin file together in the same folder." -ForegroundColor Yellow
