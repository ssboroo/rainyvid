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
# Force UTF-8 for Mongolian diagnostics on Windows ANSI code pages.
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8:backslashreplace"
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
  $MongolianSamples = @(
    @{ text="Сайн байна уу."; voice="default"; file="mongolian-tts-1.wav" },
    @{ text="RAINYVID Монгол хэлний offline дуу хоолойн шалгалт."; voice="speaker_0"; file="mongolian-tts-2.wav" },
    @{ text="Дараалсан render болон narration хэвийн ажиллаж байна."; voice="speaker_1"; file="mongolian-tts-3.wav" }
  )
  foreach ($sample in $MongolianSamples) {
    $body = @{ text=$sample.text; language="mn"; voice=$sample.voice; format="wav" } | ConvertTo-Json -Compress
    $tts = Invoke-RestMethod -Uri "http://127.0.0.1:8102/v1/speech/synthesize" -Method Post -ContentType "application/json; charset=utf-8" -Body $body -TimeoutSec 300
    if (-not $tts.job_id) { throw "Mongolian VITS synthesis did not return an audio job for $($sample.voice)." }
    $AudioFile = Join-Path $Smoke $sample.file
    Invoke-WebRequest -Uri ("http://127.0.0.1:8102/v1/audio/" + $tts.job_id) -OutFile $AudioFile -TimeoutSec 60
    if ((Get-Item $AudioFile).Length -lt 2048) { throw "Mongolian TTS output is unexpectedly small for $($sample.voice)." }
  }
  Write-Host "Three sequential Mongolian VITS offline syntheses passed." -ForegroundColor Green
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
  # Exercise the exact video request used by the installed application.
  function Test-VideoRender($Payload, [string]$FileName, [bool]$ExpectNarration) {
    $RequestJson = $Payload | ConvertTo-Json -Depth 10 -Compress
    $VideoJob = Invoke-RestMethod "http://127.0.0.1:3210/api/generate/video" -Method Post -ContentType "application/json; charset=utf-8" -Body $RequestJson -TimeoutSec 60
    $JobId = $VideoJob.data.job_id
    if ($JobId -notmatch '^[a-f0-9]{32}$') { throw "Video API did not return a render job ID." }
    $Deadline = (Get-Date).AddMinutes(15)
    do {
      Start-Sleep -Seconds 3
      $VideoStatus = Invoke-RestMethod "http://127.0.0.1:3210/api/generate/video/$JobId" -TimeoutSec 30
      Write-Host "Video render: $($VideoStatus.status) $($VideoStatus.progress)%"
      if ($VideoStatus.status -eq "failed") { throw "Video API render failed: $($VideoStatus.error)" }
    } until ($VideoStatus.status -eq "completed" -or (Get-Date) -ge $Deadline)
    if ($VideoStatus.status -ne "completed") { throw "Video API render exceeded the smoke-test deadline." }
    if ($VideoStatus.progress -ne 100 -or $VideoStatus.created_at -le 0 -or $VideoStatus.finished_at -lt $VideoStatus.created_at -or $VideoStatus.duration_seconds -ne $Payload.durationSeconds) { throw "Video render progress/timing metadata is invalid." }
    $RenderedFile = Join-Path $Smoke $FileName
    $VideoUrl = "http://127.0.0.1:3210$($VideoStatus.videoUrl)"
    Invoke-WebRequest $VideoUrl -OutFile $RenderedFile -TimeoutSec 60
    $Probe = (& $Ffprobe -v error -show_entries stream=codec_name,codec_type,width,height -show_entries format=duration -of json $RenderedFile | ConvertFrom-Json)
    $VideoStream = $Probe.streams | Where-Object { $_.codec_type -eq "video" } | Select-Object -First 1
    if ($LASTEXITCODE -ne 0 -or $VideoStream.codec_name -ne "h264" -or $VideoStream.width -ne 1280 -or $VideoStream.height -ne 720 -or [double]$Probe.format.duration -lt ($Payload.durationSeconds - 0.1)) { throw "Installed app returned an invalid MP4." }
    if ($ExpectNarration -and -not ($Probe.streams | Where-Object { $_.codec_type -eq "audio" -and $_.codec_name -eq "aac" })) { throw "Storyboard MP4 is missing its narration." }
    $Range = Invoke-WebRequest $VideoUrl -Headers @{ Range = "bytes=0-1023" } -TimeoutSec 30
    if ($Range.StatusCode -ne 206 -or $Range.RawContentLength -ne 1024) { throw "Video seeking/partial content failed." }
    Write-Host "Installed app produced verified MP4: $FileName" -ForegroundColor Green
  }
  Test-VideoRender @{
    prompt="A cinematic mountain landscape at sunset"; title="Windows video smoke";
    durationSeconds=3; aspectRatio="16:9"; language="Mongolian"; projectType="story";
    resolution="720p"; computeProfile="eco"; scene=@{ environment="mountains"; cameraMotion="dolly"; atmosphere="clear" }
  } "installed-video.mp4" $false

  $VoiceApi = Invoke-RestMethod -Uri "http://127.0.0.1:3210/api/voices" -TimeoutSec 300
  if (-not $VoiceApi.ok -or $VoiceApi.voices.Count -lt 2) { throw "Packaged UI-to-speech voice API smoke test failed." }

  # Two real reference images and offline narration must render through the same public endpoint.
  Add-Type -AssemblyName System.Drawing
  function New-ReferenceImage([System.Drawing.Color]$Color) {
    $Bitmap = [System.Drawing.Bitmap]::new(320, 180)
    $Graphics = [System.Drawing.Graphics]::FromImage($Bitmap)
    $Memory = [System.IO.MemoryStream]::new()
    try {
      $Graphics.Clear($Color)
      $Bitmap.Save($Memory, [System.Drawing.Imaging.ImageFormat]::Jpeg)
      return "data:image/jpeg;base64," + [Convert]::ToBase64String($Memory.ToArray())
    } finally {
      $Graphics.Dispose(); $Bitmap.Dispose(); $Memory.Dispose()
    }
  }
  $Reference1 = New-ReferenceImage ([System.Drawing.Color]::Red)
  $Reference2 = New-ReferenceImage ([System.Drawing.Color]::Blue)
  Test-VideoRender @{
    prompt="A two scene storyboard with reference images"; title="Reference story";
    durationSeconds=4; aspectRatio="16:9"; language="Mongolian"; projectType="story"; resolution="720p"; computeProfile="eco";
    beats=@(@{beat="Opening"; purpose="First scene"; visualDirection="First scene"; durationSeconds=2; referenceImage=$Reference1}, @{beat="Ending"; purpose="Second scene"; visualDirection="Second scene"; durationSeconds=2; referenceImage=$Reference2});
    narration=@{ text="Сайн байна уу."; language="mn" }
  } "installed-story.mp4" $true
  $TunnelClient = Join-Path $Runtime "mcp-tunnel/tunnel-client.exe"
  if (-not (Test-Path $TunnelClient)) { throw "Bundled MCP tunnel client missing." }
  & $TunnelClient help quickstart | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Bundled MCP tunnel client startup failed." }
  # Verify Sculta and the MCP protocol from the installed desktop's real server.
  function Invoke-RainyMcp([int]$Id, [string]$Method, $Parameters) {
    $Rpc = @{ jsonrpc="2.0"; id=$Id; method=$Method; params=$Parameters } | ConvertTo-Json -Depth 15 -Compress
    $Reply = Invoke-RestMethod "http://127.0.0.1:3210/mcp" -Method Post -ContentType "application/json; charset=utf-8" -Headers @{ Accept="application/json, text/event-stream"; "MCP-Protocol-Version"="2025-06-18" } -Body $Rpc -TimeoutSec 120
    if ($Reply.error -or $Reply.result.isError) { throw "MCP $Method failed: $($Reply | ConvertTo-Json -Depth 8 -Compress)" }
    return $Reply.result
  }
  $Handshake = Invoke-RainyMcp 1 "initialize" @{protocolVersion="2025-06-18";capabilities=@{};clientInfo=@{name="Windows smoke";version="1.0"}}
  if ($Handshake.serverInfo.name -ne "RAINYVID Studio") { throw "MCP initialize did not identify RAINYVID." }
  $Tools = Invoke-RainyMcp 2 "tools/list" @{}
  foreach ($ToolName in @("create_storyboard", "create_sculta_asset", "start_video_render", "get_render_status", "get_video_download")) {
    if ($Tools.tools.name -notcontains $ToolName) { throw "MCP tool missing: $ToolName" }
  }
  $AssetResult = Invoke-RainyMcp 3 "tools/call" @{name="create_sculta_asset";arguments=@{shape="tree";size=1;color="#80c78a"}}
  $ScultaAsset = $AssetResult.content[0].text | ConvertFrom-Json
  $Glb = Join-Path $Smoke "sculta-tree.glb"
  Invoke-WebRequest $ScultaAsset.modelUrl -OutFile $Glb -TimeoutSec 60
  $GlbBytes = [IO.File]::ReadAllBytes($Glb)
  if ($GlbBytes.Length -lt 12 -or [Text.Encoding]::ASCII.GetString($GlbBytes, 0, 4) -ne "glTF") { throw "Sculta GLB was invalid." }
  $McpRender = Invoke-RainyMcp 4 "tools/call" @{name="start_video_render";arguments=@{
    prompt="Make a video using the generated Sculta tree";title="MCP Sculta preview";durationSeconds=3;aspectRatio="16:9";language="Mongolian";projectType="story";resolution="720p";computeProfile="eco";referenceAssetId=$ScultaAsset.id
  }}
  $McpJobId = ($McpRender.content[0].text | ConvertFrom-Json).data.job_id
  if ($McpJobId -notmatch '^[a-f0-9]{32}$') { throw "MCP renderer did not return a job ID." }
  $McpDeadline = (Get-Date).AddMinutes(5)
  do {
    Start-Sleep -Seconds 3
    $McpStatusResult = Invoke-RainyMcp 5 "tools/call" @{name="get_render_status";arguments=@{jobId=$McpJobId}}
    $McpStatus = $McpStatusResult.content[0].text | ConvertFrom-Json
    if ($McpStatus.status -eq "failed") { throw "MCP Sculta render failed: $($McpStatus.error)" }
  } until ($McpStatus.status -eq "completed" -or (Get-Date) -ge $McpDeadline)
  if ($McpStatus.status -ne "completed" -or $McpStatus.progress -ne 100) { throw "MCP Sculta render did not complete." }
  $McpDownload = Invoke-RainyMcp 6 "tools/call" @{name="get_video_download";arguments=@{jobId=$McpJobId}}
  $McpDownloadUrl = ($McpDownload.content[0].text | ConvertFrom-Json).downloadUrl
  $McpMp4 = Join-Path $Smoke "mcp-sculta.mp4"
  Invoke-WebRequest $McpDownloadUrl -OutFile $McpMp4 -TimeoutSec 60
  & $Ffprobe -v error -show_entries stream=codec_name -of default=nw=1 $McpMp4
  if ($LASTEXITCODE -ne 0 -or (Get-Item $McpMp4).Length -lt 1024) { throw "MCP Sculta video could not be played." }
  Write-Host "Installed Sculta GLB and MCP render-to-download verified." -ForegroundColor Green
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
