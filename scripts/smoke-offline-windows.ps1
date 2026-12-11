$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ReleaseDir = Join-Path $Root "release"
$Installer = Join-Path $ReleaseDir "RAINYVID_Setup.exe"
if (-not (Test-Path $Installer)) { throw "Inno Setup installer was not created." }
$Slices = @(Get-ChildItem $ReleaseDir -Filter "RAINYVID_Setup-*.bin" -File)
if (-not $Slices) { throw "Inno Setup data slice is missing; keep the setup executable and all .bin slices together." }
$SliceBytes = ($Slices | Measure-Object -Property Length -Sum).Sum
if ($SliceBytes -lt 100MB) { throw "Installer data slices are unexpectedly small ($SliceBytes bytes)." }
$InstallDir = Join-Path $env:LOCALAPPDATA "RAINYVID-Offline-Smoke"
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
Write-Host "Installing Inno Setup bundle $Installer with $($Slices.Count) data slice(s)..."
$Install = Start-Process -FilePath $Installer -ArgumentList @("/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/DIR=$InstallDir") -Wait -PassThru
if ($Install.ExitCode -ne 0) { throw "NSIS installer exited with code $($Install.ExitCode)." }
$Runtime = Join-Path $InstallDir "resources/runtime"
$RendererDir = Join-Path $Runtime "renderer/RAINYVID-Renderer"
$SpeechDir = Join-Path $Runtime "speech/RAINYVID-Speech"
$RendererExe = Join-Path $RendererDir "RAINYVID-Renderer.exe"
$SpeechExe = Join-Path $SpeechDir "RAINYVID-Speech.exe"
$Blender = Join-Path $Runtime "blender/blender.exe"
$Ffmpeg = Join-Path $Runtime "ffmpeg/ffmpeg.exe"
$Ffprobe = Join-Path $Runtime "ffmpeg/ffprobe.exe"
$VcRedist = Join-Path $Runtime "redistributables/vc_redist.x64.exe"
foreach ($file in @($RendererExe,$SpeechExe,$Blender,$Ffmpeg,$Ffprobe,$VcRedist,(Join-Path $Runtime "models/MODEL-LICENSES/README.md"),(Join-Path $Runtime "models/MODEL-LICENSES/python-speech-licenses.md"))) { if (-not (Test-Path $file)) { throw "Installed offline asset missing: $file" } }
foreach ($modelCache in @("models--Bokhbat--mongolian-vits-tts","models--hexgrad--Kokoro-82M","models--Systran--faster-whisper-small")) {
  if (-not (Test-Path (Join-Path $Runtime ("models/huggingface/hub/" + $modelCache)))) { throw "Offline model cache missing: $modelCache" }
}

& $Blender --background --factory-startup --version | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Portable Blender failed its startup check." }
& $Ffmpeg -version | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Portable FFmpeg failed its startup check." }

$SceneScript = Get-ChildItem $RendererDir -Filter "blender_scene.py" -Recurse -File | Select-Object -First 1
if (-not $SceneScript) { throw "PyInstaller bundle omitted blender_scene.py." }
$Smoke = Join-Path $env:TEMP "rainyvid-offline-smoke"
$Frames = Join-Path $Smoke "frames"
New-Item -ItemType Directory -Force -Path $Frames | Out-Null
$Scene = Join-Path $Smoke "scene.json"
@{ prompt="A cinematic mountain landscape at dawn"; duration_seconds=3; aspect_ratio="16:9"; resolution="720p"; scene=@{ environment="mountains"; camera_motion="dolly"; time_of_day="dawn"; atmosphere="clear"; seed=42 }; width=320; height=180 } | ConvertTo-Json -Depth 8 | Set-Content -Encoding utf8 $Scene
& $Blender --background --factory-startup --threads 2 --python-exit-code 1 --python $SceneScript.FullName -- --request $Scene --output $Frames --frames 1 --fps 24 --threads 2
if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $Frames "frame_0001.png"))) { throw "Bundled Blender CPU scene smoke test failed." }
$VideoSmoke = Join-Path $Smoke "blender-smoke.mp4"
& $Ffmpeg -y -hide_banner -loglevel error -framerate 24 -i (Join-Path $Frames "frame_%04d.png") -c:v libx264 -pix_fmt yuv420p $VideoSmoke
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VideoSmoke)) { throw "FFmpeg libx264 MP4 encode smoke test failed." }

$env:HF_HOME = Join-Path $Runtime "models/huggingface"
$env:HF_HUB_CACHE = Join-Path $env:HF_HOME "hub"
$env:HF_HUB_OFFLINE = "1"
$env:TRANSFORMERS_OFFLINE = "1"
$env:PATH = (Join-Path $Runtime "ffmpeg") + [IO.Path]::PathSeparator + $env:PATH
$env:CUDA_VISIBLE_DEVICES = ""
$env:OMP_NUM_THREADS = "4"
$env:OPENBLAS_NUM_THREADS = "4"
$env:TOKENIZERS_PARALLELISM = "false"
$env:VIDEO_RENDER_BACKEND = "blender"
$env:BLENDER_BIN = $Blender
$env:FFMPEG_BINARY = $Ffmpeg
$env:VIDEO_OUTPUT_DIR = Join-Path $Smoke "videos"
$env:HOST = "127.0.0.1"
$env:PORT = "8101"
$env:RENDER_THREADS = "2"
$Renderer = Start-Process -FilePath $RendererExe -PassThru -WindowStyle Hidden
$env:AUDIO_OUTPUT_DIR = Join-Path $Smoke "audio"
$env:PORT = "8102"
$Speech = Start-Process -FilePath $SpeechExe -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $Smoke "speech-stderr.log")

function Wait-LocalPort([int]$Port, [int]$TimeoutSeconds = 240) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try { $client.Connect("127.0.0.1", $Port); $client.Close(); return } catch { $client.Dispose(); Start-Sleep -Seconds 2 }
  }
  throw "Local worker port $Port did not open."
}
try {
  Wait-LocalPort 8101
  Wait-LocalPort 8102
  $rendererHealth = Invoke-RestMethod "http://127.0.0.1:8101/health" -TimeoutSec 30
  $speechHealth = Invoke-RestMethod "http://127.0.0.1:8102/health" -TimeoutSec 30
  if ($rendererHealth.gpu_required -ne $false) { throw "Renderer is not reporting CPU-only mode." }
  if ($speechHealth.service -ne "open-tts") { throw "Speech worker health response is invalid." }
  $voices = Invoke-RestMethod "http://127.0.0.1:8102/v1/voices" -TimeoutSec 300
  if ($voices.voices.Count -lt 2) { throw "Mongolian VITS speaker metadata did not load from the offline cache." }
  $body = @{ text="Сайн байна уу. RAINYVID бүрэн offline горимд ажиллаж байна."; language="mn"; voice="speaker_0"; format="wav" } | ConvertTo-Json
  $tts = Invoke-RestMethod -Uri "http://127.0.0.1:8102/v1/speech/synthesize" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 300
  if (-not $tts.job_id) { throw "Mongolian VITS synthesis did not return an audio job." }
  $AudioFile = Join-Path $Smoke "mongolian-tts.wav"
  Invoke-WebRequest -Uri ("http://127.0.0.1:8102/v1/audio/" + $tts.job_id) -OutFile $AudioFile -TimeoutSec 60
  if ((Get-Item $AudioFile).Length -lt 2048) { throw "Mongolian TTS output is unexpectedly small." }
  Stop-Process -Id $Speech.Id -Force
  Start-Sleep -Seconds 2
  $Speech = Start-Process -FilePath $SpeechExe -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $Smoke "speech-stderr.log")
  Wait-LocalPort 8102
  $kokoroBody = @{ text="RAINYVID offline speech engine test."; language="en"; voice="af_heart"; format="wav" } | ConvertTo-Json
  $kokoro = Invoke-RestMethod -Uri "http://127.0.0.1:8102/v1/speech/synthesize" -Method Post -ContentType "application/json" -Body $kokoroBody -TimeoutSec 300
  $KokoroFile = Join-Path $Smoke "kokoro-tts.wav"
  Invoke-WebRequest -Uri ("http://127.0.0.1:8102/v1/audio/" + $kokoro.job_id) -OutFile $KokoroFile -TimeoutSec 60
  if ((Get-Item $KokoroFile).Length -lt 2048) { throw "Kokoro offline synthesis failed." }
  foreach ($sample in @(@{lang="zh";voice="zf_xiaobei";text="你好，这是离线语音合成测试。";file="kokoro-zh.wav"})) {
    $sampleBody = @{ text=$sample.text; language=$sample.lang; voice=$sample.voice; format="wav" } | ConvertTo-Json
    $sampleResult = Invoke-RestMethod -Uri "http://127.0.0.1:8102/v1/speech/synthesize" -Method Post -ContentType "application/json" -Body $sampleBody -TimeoutSec 300
    $sampleFile = Join-Path $Smoke $sample.file
    Invoke-WebRequest -Uri ("http://127.0.0.1:8102/v1/audio/" + $sampleResult.job_id) -OutFile $sampleFile -TimeoutSec 60
    if ((Get-Item $sampleFile).Length -lt 2048) { throw "Kokoro $($sample.lang) offline synthesis failed." }
  }
  Stop-Process -Id $Speech.Id -Force
  Start-Sleep -Seconds 2
  $Speech = Start-Process -FilePath $SpeechExe -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $Smoke "speech-stderr.log")
  Wait-LocalPort 8102
  $alignment = Invoke-RestMethod -Uri "http://127.0.0.1:8102/v1/lyrics/align" -Method Post -Form @{ audio=(Get-Item $KokoroFile); lyrics="RAINYVID offline speech engine test."; language="en"; model="small" } -TimeoutSec 300
  if (-not $alignment.ok -or $alignment.model -ne "small") { throw "faster-whisper small offline alignment smoke test failed." }

  # Stop the direct workers, then verify the packaged Electron app supervises
  # the local renderer/speech workers and serves the Next.js UI itself.
  Stop-Process -Id $Speech.Id -Force
  Stop-Process -Id $Renderer.Id -Force
  Start-Sleep -Seconds 2
  $env:RAINYVID_SMOKE_TEST = "1"
  $AppExe = Join-Path $InstallDir "RAINYVID.exe"
  $App = Start-Process -FilePath $AppExe -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $Smoke "desktop-stderr.log")
  Wait-LocalPort 3210
  Wait-LocalPort 8101
  Wait-LocalPort 8102
  $Page = Invoke-WebRequest -Uri "http://127.0.0.1:3210/" -TimeoutSec 60
  if ($Page.StatusCode -ne 200 -or $Page.Content -notmatch "RAINYVID") { throw "Packaged Electron app did not serve the local RAINYVID UI." }
  $VoiceApi = Invoke-RestMethod -Uri "http://127.0.0.1:3210/api/voices" -TimeoutSec 300
  if (-not $VoiceApi.ok -or $VoiceApi.voices.Count -lt 2) { throw "Packaged UI-to-speech voice API smoke test failed." }
  Remove-Item Env:RAINYVID_SMOKE_TEST -ErrorAction SilentlyContinue
  Write-Host "Installed offline smoke passed: Inno Setup bundle, Blender CPU, FFmpeg/libx264, Mongolian VITS, Kokoro English/Mandarin and faster-whisper." -ForegroundColor Green
} catch {
  foreach ($LogName in @("speech-stderr.log", "desktop-stderr.log")) {
    $Log = Join-Path $Smoke $LogName
    if (Test-Path $Log) { Get-Content $Log -Tail 100 | Write-Host }
  }
  throw
} finally {
  if ($App -and -not $App.HasExited) { & taskkill.exe /PID $App.Id /T /F | Out-Null }
  if ($Renderer -and -not $Renderer.HasExited) { Stop-Process -Id $Renderer.Id -Force }
  if ($Speech -and -not $Speech.HasExited) { Stop-Process -Id $Speech.Id -Force }
}
