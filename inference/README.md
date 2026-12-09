# RAINYVID open-model inference workers

This deployment keeps all model weights and inference on a separate cloud server. The Windows desktop only sends requests and receives media.

## Selected open models

- Video: `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` (Apache-2.0). First MVP is short 480p text-to-video, up to 5 seconds per job.
- Multilingual speech: Kokoro 82M via the `kokoro` package (English, Spanish, French, Hindi, Italian, Portuguese, Japanese, Chinese).
- Mongolian speech: `Bokhbat/mongolian-vits-tts` (Apache-2.0), using the model's published Coqui Synthesizer usage.

Wan is the smallest official Wan2.1 text-to-video checkpoint. It still needs a CUDA GPU; budget a remote GPU with at least 16 GB VRAM for a reliable first deployment. Do not install the video weights on the end user's Windows PC.

## Start on a dedicated NVIDIA cloud GPU host

Requirements: Linux x86_64, NVIDIA driver with Container Toolkit, Docker Compose plugin, and at least 16 GB GPU VRAM. The speech service can run on CPU.

```bash
cd inference
docker compose up --build -d
docker compose logs -f video speech
```

First startup downloads the Wan model and TTS weights into the persistent `model-cache` volume. Video generation is asynchronous; TTS returns a WAV URL.

## RAINYVID web server environment

Set these server-side values (never expose them as NEXT_PUBLIC variables):

```env
VIDEO_PROVIDER=wan2.1-1.3b
VIDEO_PROVIDER_URL=http://YOUR_GPU_HOST:8101/v1/video/jobs
VIDEO_PROVIDER_COST_CLASS=paid
VIDEO_PROVIDER_ESTIMATED_COST_USD=0.001
VIDEO_PROVIDER_ALLOW_PAID=false

SPEECH_PROVIDER=kokoro-mongolian-vits
SPEECH_PROVIDER_URL=http://YOUR_SPEECH_HOST:8102/v1/speech/synthesize
SPEECH_PROVIDER_COST_CLASS=free
SPEECH_PROVIDER_ESTIMATED_COST_USD=0
```

The video worker uses a GPU server and therefore has an infrastructure cost even though the model weights are open source. Keep `VIDEO_PROVIDER_ALLOW_PAID=false` until the operator approves a real GPU budget and configures an accurate cost estimate. If the GPU is hosted on a separate machine, expose the API only behind HTTPS and authentication/firewall rules; do not publish unauthenticated ports.

## Important limits

- The initial Wan endpoint accepts 1–5 seconds at 480p. It is not yet a complete long-form movie pipeline.
- Video job state is in process memory and resets if the worker restarts. Add Redis/PostgreSQL and object storage before production multi-user deployment.
- TTS output is WAV. MP3/OGG transcoding and persistent object storage are follow-up tasks.
- Kokoro does not include Mongolian; Mongolian requests use the separate VITS model.
- Open weights do not mean free compute. A public free GPU service with unlimited availability is not guaranteed.
