$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Assets = Join-Path $Root "offline-assets"
$Runtime = Join-Path $Root "offline-runtime"
$Python = (Get-Command python -ErrorAction Stop).Source

function Require-Path([string]$Path, [string]$Description) {
  if (-not (Test-Path $Path)) { throw "Offline bundle missing $Description at $Path. Stage it before building; installer must not fetch anything on the user's PC." }
}

Write-Host "RAINYVID FULL OFFLINE WINDOWS BUILD" -ForegroundColor Cyan
Require-Path (Join-Path $Assets "blender/blender.exe") "portable Blender"
Require-Path (Join-Path $Assets "ffmpeg/ffmpeg.exe") "FFmpeg"
Require-Path (Join-Path $Assets "models/huggingface") "Hugging Face model cache"
Require-Path (Join-Path $Assets "models/tts") "Coqui/Kokoro model cache"
Require-Path (Join-Path $Assets "models/MODEL-LICENSES") "model license and attribution files"

$RequiredModels = @("Bokhbat", "btsee", "hexgrad", "Systran")
$CacheFiles = Get-ChildItem (Join-Path $Assets "models/huggingface") -Recurse -File -ErrorAction SilentlyContinue
foreach ($model in $RequiredModels) {
  if (-not ($CacheFiles | Where-Object { $_.FullName -match [regex]::Escape($model) })) {
    throw "Required offline model cache not found for $model. Refusing to build an installer that downloads weights at first launch."
  }
}
if (-not (Test-Path (Join-Path $Assets "models/MODEL-LICENSES/README.md"))) {
  throw "Add model license and attribution inventory at offline-assets/models/MODEL-LICENSES/README.md"
}

if (Test-Path $Runtime) { Remove-Item $Runtime -Recurse -Force }
New-Item -ItemType Directory -Force -Path $Runtime | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Runtime "renderer") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Runtime "speech") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Runtime "blender") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Runtime "ffmpeg") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Runtime "models") | Out-Null

& $Python -m pip install --upgrade pip
& $Python -m pip install -r (Join-Path $Root "scripts/desktop-renderer-requirements.txt")
& $Python -m PyInstaller --noconfirm --clean --onedir --name RAINYVID-Renderer --paths (Join-Path $Root "inference/code-renderer") --collect-all uvicorn --collect-all fastapi --collect-all PIL --collect-all numpy (Join-Path $Root "inference/code-renderer/desktop_entry.py")
if ($LASTEXITCODE -ne 0) { throw "Renderer PyInstaller build failed." }
Copy-Item (Join-Path $Root "dist/RAINYVID-Renderer") (Join-Path $Runtime "renderer/RAINYVID-Renderer") -Recurse -Force

& $Python -m pip install -r (Join-Path $Root "scripts/desktop-speech-requirements.txt")
& $Python -m PyInstaller --noconfirm --clean --onedir --name RAINYVID-Speech --paths (Join-Path $Root "inference/speech") --collect-all uvicorn --collect-all fastapi --collect-all torch --collect-all TTS --collect-all kokoro --collect-all f5_tts --collect-all oron_tts --collect-all huggingface_hub --collect-all faster_whisper --collect-all ctranslate2 --collect-all soundfile --collect-all librosa --collect-all transformers (Join-Path $Root "inference/speech/desktop_entry.py")
if ($LASTEXITCODE -ne 0) { throw "Speech/voice PyInstaller build failed." }
Copy-Item (Join-Path $Root "dist/RAINYVID-Speech") (Join-Path $Runtime "speech/RAINYVID-Speech") -Recurse -Force

Copy-Item (Join-Path $Assets "blender/*") (Join-Path $Runtime "blender") -Recurse -Force
Copy-Item (Join-Path $Assets "ffmpeg/*") (Join-Path $Runtime "ffmpeg") -Recurse -Force
Copy-Item (Join-Path $Assets "models/*") (Join-Path $Runtime "models") -Recurse -Force

Require-Path (Join-Path $Runtime "blender/blender.exe") "staged Blender executable"
Require-Path (Join-Path $Runtime "ffmpeg/ffmpeg.exe") "staged FFmpeg executable"
Require-Path (Join-Path $Runtime "models/huggingface") "copied model cache"
Require-Path (Join-Path $Runtime "models/tts") "copied TTS cache"

Write-Host "Offline runtime staged. Building NSIS installer..." -ForegroundColor Green
Push-Location $Root
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Next.js build failed." }
  npx electron-builder --win nsis
  if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed." }
} finally { Pop-Location }
Write-Host "Installer built with local engines and preloaded model caches." -ForegroundColor Green
