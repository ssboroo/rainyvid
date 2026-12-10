# RAINYVID

**A code-first cinematic video studio with a Windows desktop client.**

RAINYVID turns storyboards into rendered MP4 motion videos using procedural graphics. The default renderer uses Python, Pillow, NumPy and FFmpeg on CPU. It does not download video-model weights and does not require a GPU.

## Default video engine

- CPU-only procedural cinematic renderer.
- Animated atmospheric backgrounds, parallax skyline, particles, light rays, camera-like drift, scene titles and captions.
- H.264 MP4 output in landscape, portrait and square formats.
- Asynchronous rendering with job progress and MP4 retrieval.
- No GPU, CUDA, paid generative-video API or model weights required.

This is code-generated motion graphics, not generative AI footage. It does not create photorealistic people, natural environments or arbitrary physical actions from text. Cinematic quality comes from authored scene templates, procedural layers, composition, motion, color, sound design and editing.

## Run the code renderer

Requirements: Docker Engine and Docker Compose. No NVIDIA runtime needed.

```bash
cd inference
docker compose up --build -d
```

Copy `.env.example` to `.env.local`. The web app connects to the local CPU renderer at port 8101. Speech runs on port 8102, and the isolated OronTTS Python 3.12 worker runs on port 8103.

## Windows desktop — full offline target

The intended end-user experience is one NSIS installer. The release build keeps Python runtimes isolated: isolated Python 3.11 environments for renderer and Coqui/Kokoro/Whisper, and an isolated Python 3.12+ environment for OronTTS. It must bundle Electron/Chromium, the Next.js UI, PyInstaller-packaged CPU renderer and speech workers, portable Blender, FFmpeg, Mongolian VITS, OronTTS, Kokoro and faster-whisper model caches (XTTS-v2 is intentionally excluded because its model license is non-commercial). End users must not install Python, Node.js, Docker, Blender or FFmpeg, configure API keys, or download models after setup.

Build on a connected Windows build machine after staging the portable binaries and model caches described in [offline-assets](offline-assets/README.md):

```powershell
py -3.11 -m pip install -r scripts/offline-assets-requirements.txt
py -3.11 scripts/fetch-offline-models.py
npm run desktop:pack:offline
```

The offline packaging script fails closed when a required binary/model cache or license inventory is absent. The regular Electron shell is not the full offline product and must not be presented as the final offline installer.

## Open-source integration engines

See [the integration architecture](docs/OPEN_SOURCE_INTEGRATIONS.md) for HyperFrames motion-graphics rendering, Phrasync-compatible lyric timing, Reelwright-style story production, OpenChatCut-inspired audio timelines, and local FFmpeg mastering. These adapters are opt-in; HyperFrames requires Node.js 22.19+ and FFmpeg.

## Current implementation

- Multilingual project setup and storyboard planning.
- CPU procedural video worker and asynchronous job status.
- MP4 proxy route back through the app.
- Optional Kokoro / Mongolian VITS CPU speech worker.
- Electron desktop shell and Windows installer workflow.

## Not yet complete

- Rich authored cinematic scene library, 2.5D/3D environments, character animation and advanced compositing.
- Production user accounts, persistent project database, durable job queue and object storage.
- Full offline Windows installer still in progress: local worker supervisor and packaging pipeline are implemented, but portable Blender/FFmpeg and multi-GB model assets must still be staged and the resulting installer must pass offline smoke tests.
- Final QA of Windows installer and end-to-end rendering on target hardware.

## Important

CPU rendering is not instantaneous. Longer and higher-resolution videos need more CPU time, memory and disk space. "No GPU" does not mean zero hardware usage or zero hosting/electricity cost.

## License

MIT. See LICENSE.
