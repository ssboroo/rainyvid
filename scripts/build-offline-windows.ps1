$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Runtime = Join-Path $Root "offline-runtime"
$Py = (Get-Command py -ErrorAction Stop).Source

function Require-Path([string]$Path, [string]$Description) {
  if (-not (Test-Path $Path)) { throw "Offline bundle missing $Description at $Path. Stage it before building; installer must not fetch anything on the user's PC." }
}
function Invoke-Python([string]$Version, [string[]]$Arguments) {
  & $Py "-$Version" @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Python $Version command failed: $Arguments" }
}

Write-Host "RAINYVID FULL OFFLINE WINDOWS BUILD" -ForegroundColor Cyan
# Build each worker in its own venv; never share or pollute Python site-packages.
$VenvRoot = Join-Path $Root "build/venvs"
$RendererPy = Join-Path $VenvRoot "renderer/Scripts/python.exe"
$SpeechPy = Join-Path $VenvRoot "speech/Scripts/python.exe"
$OronPy = Join-Path $VenvRoot "oron/Scripts/python.exe"
New-Item -ItemType Directory -Force -Path $VenvRoot | Out-Null
Invoke-Python "3.11" @("-m", "venv", (Join-Path $VenvRoot "renderer"))
Invoke-Python "3.11" @("-m", "venv", (Join-Path $VenvRoot "speech"))
Invoke-Python "3.12" @("-m", "venv", (Join-Path $VenvRoot "oron"))
function Invoke-Venv([string]$Python, [string[]]$Arguments) {
  & $Python @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Isolated Python command failed: $Arguments" }
}

Require-Path (Join-Path $Assets "blender/blender.exe") "portable Blender"
Require-Path (Join-Path $Assets "ffmpeg/ffmpeg.exe") "FFmpeg"
Require-Path (Join-Path $Assets "models/huggingface/hub") "Hugging Face hub model cache"
Require-Path (Join-Path $Assets "models/MODEL-LICENSES/README.md") "model license and attribution inventory"

$RequiredModels = @("Bokhbat", "btsee", "hexgrad", "Systran")
$CacheFiles = Get-ChildItem (Join-Path $Assets "models/huggingface/hub") -Recurse -File -ErrorAction SilentlyContinue
foreach ($model in $RequiredModels) {
  if (-not ($CacheFiles | Where-Object { $_.FullName -match [regex]::Escape($model) })) {
    throw "Required offline model cache not found for $model. Refusing to build an installer that downloads weights at first launch."
  }
}

if (Test-Path $Runtime) { Remove-Item $Runtime -Recurse -Force }
$RuntimeDirs = @("renderer", "speech", "oron", "blender", "ffmpeg", "models")
foreach ($dir in $RuntimeDirs) { New-Item -ItemType Directory -Force -Path (Join-Path $Runtime $dir) | Out-Null }

# CPU procedural renderer: Python 3.11.
Invoke-Venv $RendererPy @("-m", "pip", "install", "--upgrade", "pip")
Invoke-Venv $RendererPy @("-m", "pip", "install", "-r", (Join-Path $Root "scripts/desktop-renderer-requirements.txt"))
Invoke-Venv $RendererPy @("-m", "PyInstaller", "--noconfirm", "--clean", "--onedir", "--name", "RAINYVID-Renderer", "--distpath", (Join-Path $Root "dist/renderer"), "--workpath", (Join-Path $Root "build/renderer"), "--specpath", (Join-Path $Root "build/spec/renderer"), "--paths", (Join-Path $Root "inference/code-renderer"), "--collect-all", "uvicorn", "--collect-all", "fastapi", "--collect-all", "PIL", "--collect-all", "numpy", (Join-Path $Root "inference/code-renderer/desktop_entry.py"))
Copy-Item (Join-Path $Root "dist/renderer/RAINYVID-Renderer") (Join-Path $Runtime "renderer/RAINYVID-Renderer") -Recurse -Force

# Coqui XTTS/VITS, Kokoro and Whisper: Python 3.10.
Invoke-Venv $SpeechPy @("-m", "pip", "install", "--upgrade", "pip")
Invoke-Venv $SpeechPy @("-m", "pip", "install", "-r", (Join-Path $Root "scripts/desktop-speech-requirements.txt"))
Invoke-Venv $SpeechPy @("-m", "PyInstaller", "--noconfirm", "--clean", "--onedir", "--name", "RAINYVID-Speech", "--distpath", (Join-Path $Root "dist/speech"), "--workpath", (Join-Path $Root "build/speech"), "--specpath", (Join-Path $Root "build/spec/speech"), "--paths", (Join-Path $Root "inference/speech"), "--collect-all", "uvicorn", "--collect-all", "fastapi", "--collect-all", "torch", "--collect-all", "TTS", "--collect-all", "kokoro", "--collect-all", "huggingface_hub", "--collect-all", "faster_whisper", "--collect-all", "ctranslate2", "--collect-all", "soundfile", "--collect-all", "librosa", "--collect-all", "transformers", (Join-Path $Root "inference/speech/desktop_entry.py"))
Copy-Item (Join-Path $Root "dist/speech/RAINYVID-Speech") (Join-Path $Runtime "speech/RAINYVID-Speech") -Recurse -Force

# OronTTS + F5-TTS: Python 3.12+, separate process and package environment.
Invoke-Venv $OronPy @("-m", "pip", "install", "--upgrade", "pip")
Invoke-Venv $OronPy @("-m", "pip", "install", "-r", (Join-Path $Root "scripts/desktop-oron-requirements.txt"))
Invoke-Venv $OronPy @("-m", "PyInstaller", "--noconfirm", "--clean", "--onedir", "--name", "RAINYVID-Oron", "--distpath", (Join-Path $Root "dist/oron"), "--workpath", (Join-Path $Root "build/oron"), "--specpath", (Join-Path $Root "build/spec/oron"), "--paths", (Join-Path $Root "inference/oron-worker"), "--collect-all", "uvicorn", "--collect-all", "fastapi", "--collect-all", "torch", "--collect-all", "f5_tts", "--collect-all", "oron_tts", "--collect-all", "huggingface_hub", "--collect-all", "soundfile", (Join-Path $Root "inference/oron-worker/desktop_entry.py"))
Copy-Item (Join-Path $Root "dist/oron/RAINYVID-Oron") (Join-Path $Runtime "oron/RAINYVID-Oron") -Recurse -Force

Copy-Item (Join-Path $Assets "blender/*") (Join-Path $Runtime "blender") -Recurse -Force
Copy-Item (Join-Path $Assets "ffmpeg/*") (Join-Path $Runtime "ffmpeg") -Recurse -Force
Copy-Item (Join-Path $Assets "models/*") (Join-Path $Runtime "models") -Recurse -Force

foreach ($required in @(
  (Join-Path $Runtime "renderer/RAINYVID-Renderer/RAINYVID-Renderer.exe"),
  (Join-Path $Runtime "speech/RAINYVID-Speech/RAINYVID-Speech.exe"),
  (Join-Path $Runtime "oron/RAINYVID-Oron/RAINYVID-Oron.exe"),
  (Join-Path $Runtime "blender/blender.exe"),
  (Join-Path $Runtime "ffmpeg/ffmpeg.exe")
)) { Require-Path $required "packaged runtime executable" }

Write-Host "Offline runtime staged. Building NSIS installer..." -ForegroundColor Green
Push-Location $Root
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Next.js build failed." }
  npx electron-builder --win nsis
  if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed." }
} finally { Pop-Location }
Write-Host "Offline installer build completed. Run the clean-machine and no-network smoke tests before release." -ForegroundColor Green
