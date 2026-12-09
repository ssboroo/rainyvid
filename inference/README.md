# RAINYVID inference and rendering workers

The default video engine is the **CPU-only procedural Code Cinema renderer**. It uses Python, Pillow, NumPy and FFmpeg. It downloads no video model weights and requests no CUDA device. The optional speech worker uses CPU inference.

## Start

Requirements: Docker Engine + Docker Compose. No NVIDIA driver or GPU runtime is required.

```bash
cd inference
docker compose up --build -d
docker compose logs -f code-renderer speech
```

The first speech startup downloads the selected speech model weights. The video renderer has no model download.

## Video engine

- Worker: `code-renderer`
- Health: `GET /health`
- Submit: `POST /v1/video/jobs`
- Poll: `GET /v1/jobs/{job_id}`
- MP4: `GET /v1/videos/{job_id}`

Set RAINYVID web server environment:

```env
VIDEO_PROVIDER=rainyvid-code-renderer
VIDEO_PROVIDER_URL=http://127.0.0.1:8101/v1/video/jobs
VIDEO_PROVIDER_STATUS_URL=http://127.0.0.1:8101/v1/jobs
VIDEO_PROVIDER_COST_CLASS=free
VIDEO_PROVIDER_ESTIMATED_COST_USD=0
VIDEO_PROVIDER_ALLOW_PAID=false
```

This is procedural motion graphics, not text-to-video AI. It creates cinematic atmospheric environments, parallax skyline, particles, light rays, title cards, scene captions and H.264 MP4. It is a base engine that can be expanded with authored 2.5D/3D sets, character rigs, camera paths, compositing and sound design. It does not invent photorealistic actors or natural footage from text.

## Speech

The optional CPU speech service exposes `POST /v1/speech/synthesize` and returns a WAV file URL. Kokoro supports several languages; Mongolian uses the separate VITS model. Actual supported voice/language availability depends on the selected checkpoint.

## Production notes

- CPU rendering is compute-intensive. Start with one worker and short previews.
- Job state is in memory; add PostgreSQL/Redis and object storage for production.
- Put the services behind private networking or authenticated HTTPS before exposing them publicly.
- "Free" here means no paid model API; the machine, electricity, hosting and storage can still cost money.

## Blender 3D CPU backend

The Docker video worker now uses Blender in headless mode with Cycles explicitly set to CPU. No CUDA, OptiX or GPU device is requested. The Docker image installs Blender and FFmpeg; the Blender scene script is `code-renderer/blender_scene.py`.

Supported procedural environment kits:
- `mountains`: layered rocky peaks and snow ridges.
- `forest`: rolling terrain and procedural pine silhouettes/trees.
- `desert`: sculpted dune mesh and scattered rock formations.
- `ocean`: wave-shaped surface, moving wave-crest accents and ocean lighting.
- `city`: procedural building blocks, glass towers and rooftop beacons.
- `space`: star field, planet, ring and dark environment.

The JSON scene contract accepts:
```json
{
  "prompt": "A slow cinematic camera move through a misty pine forest at dawn",
  "durationSeconds": 8,
  "aspectRatio": "16:9",
  "resolution": "720p",
  "scene": {
    "environment": "forest",
    "cameraMotion": "dolly",
    "timeOfDay": "dawn",
    "atmosphere": "mist",
    "seed": 42
  }
}
```

Allowed scene values:
- environment: `auto | mountains | forest | desert | ocean | city | space`
- cameraMotion: `dolly | orbit | pan | crane | static`
- timeOfDay: `dawn | day | sunset | night`
- atmosphere: `clear | mist | fog | storm | dust`

When environment is `auto`, the worker infers a scene kit from English or Mongolian prompt/beat keywords. For deterministic previews, set a fixed seed. Render quality can be tuned with `BLENDER_SAMPLES` and CPU parallelism with `RENDER_THREADS`.

### Run the Blender worker

```bash
cd inference
docker compose build code-renderer
docker compose up -d code-renderer
docker compose logs -f code-renderer
```

Health reports the selected backend and whether the Blender executable is available. Set `BLENDER_BIN` to an absolute Blender executable path for a native host deployment. The Pillow renderer remains available by setting `VIDEO_RENDER_BACKEND=pillow`.

### Performance and current limits

Cycles CPU is substantially heavier than the previous Pillow preview renderer. Start with short 720p previews and 16 samples; raise samples and resolution after measuring the target CPU. 1080p is supported but may render slowly on laptop/desktop CPUs. The scene kits are procedural stylized 3D environments, not photorealistic scanned locations or human performances. Character rigs, full asset packs, audio timeline mixing, Windows-bundled Blender runtime and production installer validation remain future work.
