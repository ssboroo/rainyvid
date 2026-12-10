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

Copy `.env.example` to `.env.local`. The web app connects to the local CPU renderer at port 8101. Speech is an optional separate service on port 8102.

## Windows desktop

```powershell
npm install
npm run desktop:pack
```

The Windows installer bundles the desktop web app. The CPU renderer service must also be started or packaged with the desktop distribution; that packaging step is not yet complete.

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
- Fully bundled offline Windows renderer and speech runtime (speech models are currently downloaded into persistent worker caches on first use).
- Final QA of Windows installer and end-to-end rendering on target hardware.

## Important

CPU rendering is not instantaneous. Longer and higher-resolution videos need more CPU time, memory and disk space. "No GPU" does not mean zero hardware usage or zero hosting/electricity cost.

## License

MIT. See LICENSE.
