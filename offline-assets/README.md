# Connected build machine: offline installer inputs

Do not manually copy large assets into Git. Run the staging script on a connected Windows build machine:

```powershell
python --version  # Python 3.11.x
pwsh scripts/prepare-offline-windows.ps1
npm run desktop:pack:offline
```

The preparation script downloads the portable Blender 4.5.15 distribution, FFmpeg Windows essentials with GPL/libx264 support, and the Apache/MIT licensed model caches used by the app: Mongolian VITS, Kokoro-82M and faster-whisper small. It writes model license notices and records FFmpeg build configuration.

Expected staging layout:

```text
offline-assets/
  blender/                         # complete portable Blender distribution
  ffmpeg/                          # ffmpeg.exe, ffprobe.exe and build metadata
  espeak-ng/                       # portable eSpeak NG executable, DLL and language data
  redistributables/                # bundled Microsoft VC++ runtime used by NSIS custom install
  models/huggingface/hub/           # cached Hugging Face snapshots
  models/MODEL-LICENSES/README.md   # third-party license inventory
```

Build-time downloads occur only on the connected release machine. The end-user installer must contain every runtime and model weight, and must not download models or install Python, Node.js, Docker, Blender or FFmpeg after setup.

The build fails closed when an executable, model cache or license inventory is absent. Do not distribute the installer until the clean-machine offline smoke test passes.