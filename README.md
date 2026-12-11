# RAINYVID

**A code-first cinematic video studio with a Windows desktop client.**

RAINYVID turns storyboards into rendered MP4 motion videos using procedural graphics. The video renderer uses Blender Cycles CPU and FFmpeg; the speech worker bundles local Mongolian VITS, Kokoro (English/Mandarin) and faster-whisper models. No GPU or paid inference API is required.

## Default video engine

- Adaptive CPU renderer policy: auto-selects an installed local backend from project type, prompt intent, available RAM and CPU count; explicit backend overrides remain supported.
- Eco / Balanced / Quality resource profiles are detected automatically; GPU is never required.
- CPU-only procedural cinematic renderer.
- Animated atmospheric backgrounds, parallax skyline, particles, light rays, camera-like drift, scene titles and captions.
- H.264 MP4 output in landscape, portrait and square formats.
- Asynchronous rendering with job progress and MP4 retrieval.
- No GPU, CUDA or paid generative-video API; video generation uses procedural geometry rather than video-model weights.

This is code-generated motion graphics, not generative AI footage. It does not create photorealistic people, natural environments or arbitrary physical actions from text. Cinematic quality comes from authored scene templates, procedural layers, composition, motion, color, sound design and editing.

## Run the code renderer

Requirements: Docker Engine and Docker Compose. No NVIDIA runtime needed.

```bash
cd inference
docker compose up --build -d
```

Copy `.env.example` to `.env.local`. The web app connects to the local CPU renderer at port 8101. Speech runs on port 8102. The local speech worker uses Mongolian VITS speaker presets and Kokoro English and Mandarin preset voices.

## Windows desktop — full offline target

The intended end-user experience is one NSIS installer. The release build uses separate Python 3.11 virtual environments for renderer and speech, with CPU-only PyTorch. It bundles Electron/Chromium, the Next.js UI, PyInstaller-packaged CPU workers, portable Blender, FFmpeg, Mongolian VITS, Kokoro and faster-whisper model caches. OronTTS and XTTS-v2 are excluded pending license compatibility review. End users must not install Python, Node.js, Docker, Blender or FFmpeg, configure API keys, or download models after setup.

Build on a connected Windows build machine after staging portable binaries and model caches:

```powershell
pwsh scripts/prepare-offline-windows.ps1
npm run desktop:pack:offline
```

The offline packaging script fails closed when a required binary/model cache or license inventory is absent. The regular Electron shell is not the full offline product and must not be presented as the final offline installer.

## Open-source integration engines

See [the integration architecture](docs/OPEN_SOURCE_INTEGRATIONS.md) for HyperFrames motion-graphics rendering, Phrasync-compatible lyric timing, Reelwright-style story production, OpenChatCut-inspired audio timelines, and local FFmpeg mastering. See the [next-generation engine roadmap](docs/NEXT_GENERATION_ENGINE_ROADMAP.md) for the low-resource architecture, optional AI shot lab, resource profiles, licensing gates and benchmark acceptance criteria. These adapters are opt-in; HyperFrames requires Node.js 22.19+ and FFmpeg.

## Current implementation

- Multilingual project setup and storyboard planning.
- CPU procedural video worker and asynchronous job status.
- MP4 proxy route back through the app.
- Offline Mongolian VITS multi-speaker presets, Kokoro multilingual presets and faster-whisper CPU lyric alignment.
- Electron desktop shell and Windows installer workflow.

## Not yet complete

- Rich authored cinematic scene library, 2.5D/3D environments, character animation and advanced compositing.
- Production user accounts, persistent project database, durable job queue and object storage.
- Full offline Windows installer is automated by the release workflow; it is not considered release-ready until the installed app passes offline startup, Mongolian TTS, renderer and media-tool smoke tests.
- Final QA of Windows installer and end-to-end rendering on target hardware.

## Important

CPU rendering is not instantaneous. Longer and higher-resolution videos need more CPU time, memory and disk space. "No GPU" does not mean zero hardware usage or zero hosting/electricity cost.

## License

MIT. See LICENSE.
