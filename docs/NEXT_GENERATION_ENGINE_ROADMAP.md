# RAINYVID Next-Generation Production Engine

## Product objective

Build a local-first, offline-capable content production studio that maximizes perceived visual quality per CPU-second, RAM byte, GPU byte and disk byte. The default path must remain useful on CPU-only Windows PCs. Optional GPU AI models must never block the core editor or installer.

This is an engineering target, not a claim that every upstream model can run quickly on every PC.

## Architecture rules

1. **One project graph, multiple render backends.** Keep a versioned, renderer-neutral scene/timeline schema. Backends consume it; they do not own project data.
2. **Cheap preview, expensive final.** Preview at reduced resolution, frame rate and samples; reuse cached assets and render only invalidated shots. Final export uses deterministic settings.
3. **Do not use diffusion for every frame.** Prefer vector/HTML motion graphics, layered 2.5D, procedural geometry and compositing for titles, explainers, lyrics, transitions and repeatable scenes. Use generative video only for shots that need it.
4. **Model-on-demand.** Optional AI weights are separately downloadable/importable; never silently place multi-GB weights in the base installer. Provide hashes, model cards, exact revisions and license manifests.
5. **Resource governor.** Detect CPU threads, RAM, available VRAM and disk; cap worker concurrency; unload models between stages; provide Eco / Balanced / Quality profiles and a hard memory ceiling.
6. **Offline-first.** Core editing, rendering, Mongolian narration, subtitles and export must work without network access or API keys after installation.
7. **No license laundering.** Audit source-code license, model-weight license, voice/data license, fonts, codecs and bundled media separately before distribution.

## Recommended engine stack

| Layer | Preferred technology | Purpose | Integration policy |
|---|---|---|---|
| Timeline / project | RAINYVID versioned JSON graph | Single source of truth for scenes, clips, audio, captions and effects | Native |
| Fast motion graphics | HyperFrames / HTML-CSS renderer | Titles, lyric videos, charts, lower thirds, product promos | Optional adapter; keep deterministic software-render path |
| Programmatic animation | Motion Canvas | Keyframed vector animation, diagrams, data storytelling | Evaluate as an alternative backend; avoid duplicating HyperFrames features |
| 3D scene authoring | Blender headless | Procedural environments, camera paths, geometry and depth passes | Shot-level backend, not mandatory for every frame |
| Media pipeline | FFmpeg + ffprobe | Decode, encode, mix, mux, subtitles, proxies and final mastering | Core; pin exact build and honor GPL/LGPL configuration |
| Compositing / finishing | Natron or Blender compositor | Layer compositing, masks, color and effects | Optional advanced module; review GPL distribution obligations |
| Local AI orchestration | ComfyUI API / workflow JSON | Optional image/video generation and enhancement graphs | Optional advanced mode; never a core runtime dependency |
| Image-to-video / video generation | Wan 2.2 TI2V-5B first candidate; evaluate LTX family and FramePack | Short AI-generated shots and image animation | Optional GPU plugin; benchmark on actual target hardware and check exact weight license |
| Low-VRAM model runner | WanGP / quantized ComfyUI workflows | Model offload and low-VRAM execution | Research/integration candidate, not guaranteed on all GPUs |
| Image enhancement | Real-ESRGAN family | Upscale selected stills / frames | Optional post-process; quality and speed presets |
| Frame interpolation | RIFE | Convert selected shots to higher FPS | Optional; do not interpolate every clip by default |
| Speech | Existing Mongolian VITS + Kokoro | Local Mongolian voice and English/Mandarin presets | Keep current tested stack; add voices only after language and license QA |
| Speech recognition / alignment | faster-whisper | Transcription, subtitle and lyric alignment | CPU-capable optional stage; choose model size adaptively |
| Audio mastering | FFmpeg filters + native loudness meter | Voice/music/SFX mix, ducking, loudness normalization | Core deterministic stage |

## Quality-per-compute pipeline

1. **Story planner:** script, scene beats, shot list, duration and aspect ratio.
2. **Asset planner:** reuse local asset library; generate or import only missing images/audio.
3. **Storyboard preview:** low-resolution contact sheet before expensive rendering.
4. **Shot classification:** vector / 2.5D / procedural 3D / AI-generated footage.
5. **Depth and motion:** parallax layers and camera moves where they outperform full 3D rendering.
6. **Shot rendering:** render independent shots in bounded parallel workers; cache by content hash.
7. **Narration and alignment:** synthesize voice once, align captions to audio, allow manual correction.
8. **Timeline assembly:** deterministic FFmpeg graph with transitions, captions, music, SFX and ducking.
9. **Selective enhancement:** upscale or interpolate only shots that benefit; preserve original audio and frame timing.
10. **Final master:** H.264 compatibility preset plus optional high-quality archive preset; verify output with ffprobe.

## Resource profiles

| Profile | Preview | Final render | Worker policy |
|---|---|---|---|
| Eco | 540p / 12 fps proxy | 720p / 24 fps | 1–2 CPU workers, low memory, no AI diffusion |
| Balanced | 720p / 24 fps proxy | 1080p / 24 fps | CPU thread cap; GPU used only if supported |
| Quality | 1080p proxy | 1080p / 30 or 60 fps | More samples/effects; optional GPU AI enhancement |

These are target presets, not performance guarantees. The app must adapt to actual memory and throughput measurements.

## Model and licensing gates

- Wan 2.2, LTX variants, FramePack, HunyuanVideo and other video models must be evaluated by exact checkpoint, not family name. Code license and weight license can differ.
- Prefer permissive licenses for bundled defaults. Community, research-only, non-commercial, regional or revenue-capped licenses must remain opt-in or be excluded from commercial distribution.
- ComfyUI and some editor/compositor projects use copyleft licenses. Keep them as optional external processes unless distribution and network-use obligations are reviewed.
- Record upstream URL, immutable commit/tag, model revision, SHA-256, license text, attribution and redistribution permission in a generated SBOM/model manifest.
- Do not bundle music, fonts, stock footage or voices without redistribution rights.

## Implementation phases

### Phase A — foundation and measurable performance
- Stabilize the existing Blender / FFmpeg / speech offline installer first.
- Add a versioned scene/timeline schema and backend capability discovery.
- Add resource governor, job cancellation, cache keys, proxy previews and bounded worker queues.
- Add benchmark fixtures: 10-second lyric video, 30-second promo, 60-second explainer, 3D landscape shot.
- Report render time, peak RAM, peak VRAM, output bitrate, dropped frames and subjective quality checklist.

### Phase B — lightweight production quality
- Add HyperFrames and/or Motion Canvas shot backend behind adapters.
- Add curated Mongolian typography, safe margins, kinetic type, charts, lyric templates and reusable transitions.
- Add 2.5D depth/parallax pipeline with cached depth maps and motion constraints.
- Add audio ducking, loudness normalization, beat markers and subtitle correction UI.

### Phase C — optional AI shot lab
- Add ComfyUI as an optional local plugin with a health check and workflow versioning.
- Benchmark Wan 2.2 TI2V-5B and a current LTX checkpoint on RTX 4060 8GB-class hardware using low-VRAM/offload settings; do not promise real-time performance.
- Offer image-to-video first; expose text-to-video only when model quality and hardware allow it.
- Add Real-ESRGAN and RIFE as selective enhancement nodes with before/after preview and time-cost estimate.

### Phase D — professional finishing and release
- Add optional compositing backend, color management, scopes and export validation.
- Build one installer profile for CPU core and a separate optional AI model pack to avoid a huge mandatory download.
- Run clean Windows offline install tests and repeatable benchmark suite before calling the product production-ready.

## Acceptance criteria

- Core project opens, previews, renders and exports with network disabled.
- No required API key or first-run model download.
- CPU-only mode never imports CUDA-only modules or assumes a GPU.
- Eco profile remains responsive under the configured RAM ceiling.
- Cancel/retry/resume does not corrupt projects or leave orphaned workers.
- Every bundled binary, model, font and media asset has provenance and license metadata.
- Benchmarks compare the same source project and quality target; no speed claims without measured results.
- Windows installer smoke tests cover install, offline launch, Mongolian TTS, render, export, uninstall and clean reinstall.
