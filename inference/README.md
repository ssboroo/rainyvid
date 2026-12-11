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

### Bundled typography and voice library

- The web/Electron app self-hosts **Noto Sans** (Mongolian Cyrillic, multiple weights), **Noto Serif**, **Manrope**, and **Noto Sans Mongolian** (traditional vertical Mongolian script glyph coverage). Font packages are bundled at build time; no Google Fonts runtime request is required. Noto font packages are SIL Open Font License 1.1.
- `GET /v1/voices` lists available local speech engines and saved voice profiles.
- `POST /v1/voices/clone` accepts a clean 3–30 second reference recording (WAV/MP3/FLAC/OGG/M4A, max 25 MB), requires explicit speaker consent, normalizes it with FFmpeg and stores a local profile.
- `POST /v1/speech/synthesize` accepts optional `voice_profile_id`. Mongolian has **OronTTS F5-TTS male and female presets** plus consent-gated custom reference-voice cloning (3–30 second sample and exact reference transcript). Inference is CPU-only in this worker and may be slow; model weights download on first use.
- Bokhbat Mongolian VITS remains as the lightweight base voice. OronTTS model weights are **CC-BY-4.0** (attribution required), and its upstream code is MIT. Attribution: Battseren Badral, “OronTTS: Mongolian Text-to-Speech” (2026), https://huggingface.co/btsee/oron-tts. The model card reports wideband output around 8 kHz, self-reported evaluation metrics, and no independent listening test; validate pronunciation and audio quality before production.
- Coqui XTTS-v2 remains an optional reference-voice cloning engine for its 17 published non-Mongolian languages. Its weights are governed by the separate Coqui Public Model License; review commercial-use conditions before redistributing weights or offering paid hosted cloning. Keep reference recordings private, delete profiles when no longer needed, and never clone another person without explicit permission.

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

## Mongolian voice, multilingual narration and lyric timing

The speech worker now exposes two independent local endpoints:

- `POST /v1/speech/synthesize`: Kokoro for its supported multilingual voices and the configured Mongolian VITS checkpoint for `mn` / `Mongolian`.
- `POST /v1/lyrics/align`: CPU-only faster-whisper int8 transcription with word timestamps, followed by monotonic fuzzy matching against user-supplied lyrics. Returns per-word and per-line timing plus LRC text. The API is also exposed by the Next.js app at `POST /api/lyrics/align` (multipart fields: `audio`, `lyrics`, optional `language=mn|en|auto`, `model=tiny|base|small|medium|large-v3-turbo`).

Example:
```bash
curl -X POST http://localhost:8102/v1/lyrics/align \
  -F "audio=@song.wav" -F "lyrics=$(cat lyrics.txt)" \
  -F "language=mn" -F "model=small"
```

Alignment is an assisted first pass, not guaranteed exact karaoke timing for sung Mongolian. ASR may mishear lyrics, and the fuzzy matcher marks weakly matched lines for manual review. The endpoint does not upload audio to a cloud provider; temporary audio is deleted after processing. The first use downloads the selected ASR model into the local Hugging Face cache. Set `ASR_CPU_THREADS` to control CPU threads.

### Open-source integration map

| Capability | Project / engine | RAINYVID status |
|---|---|---|
| Mongolian speech synthesis | [Bokhbat Mongolian VITS](https://huggingface.co/Bokhbat/mongolian-vits-tts) | Existing CPU TTS adapter |
| Multilingual narration | [Kokoro](https://github.com/hexgrad/kokoro) | Existing local adapter for supported languages |
| Mongolian TTS research alternative | [mongolian-voice](https://github.com/e9tgldr/mongolian-voice) | Evaluating; not the default checkpoint |
| Speech recognition and word timing | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Integrated CPU int8 lyric alignment |
| Sung-vocal lyric alignment | [turbo-lyrics](https://github.com/LoggeL/turbo-lyrics) | Evaluated as a higher-accuracy follow-up; its registered aligner checkpoints are language-specific |
| Voice conversion / singing voice conversion | [RVC](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI), [so-vits-svc](https://github.com/svc-develop-team/so-vits-svc) | Not bundled yet; optional isolated worker is required. Use only voice models and recordings with explicit permission |
| Vocal / music stem separation | [Demucs](https://github.com/facebookresearch/demucs) | Candidate optional CPU worker; not in the default image |
| Procedural 3D | Blender | Integrated headless CPU scene renderer |
| Final audio/video mux | FFmpeg | Integrated for video encoding; full multi-track audio mixer is still pending |

### Voice conversion and rights

Text-to-speech and voice conversion are different tasks. The current Mongolian VITS path synthesizes a configured voice; it does not clone an arbitrary person. RVC / so-vits-svc require separate model weights, dependencies and a conversion runtime, so they are deliberately not installed in the core speech container. Add them as an opt-in sidecar only after selecting a compatible checkpoint and verifying its code, dataset and model-weight licenses. Never upload or clone another person's voice without their explicit consent.

### Suggested end-to-end project flow

1. Storyboard planner creates scene beats and narration paragraphs.
2. Mongolian VITS / Kokoro generates narration per scene.
3. User imports a music track and lyrics; CPU alignment returns editable word timestamps.
4. Blender CPU renders the procedural scene sequence.
5. The timeline editor combines scenes, narration, music, lyric highlights, subtitles and sound effects; export uses FFmpeg.
6. User reviews uncertain lyric matches and voice pronunciations before final export.

The lyric-alignment API and local speech endpoints are implemented, but the web UI timeline editor, automatic voice/music ducking, RVC conversion sidecar, Demucs stem separation and final one-click orchestration are not yet complete.

