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
