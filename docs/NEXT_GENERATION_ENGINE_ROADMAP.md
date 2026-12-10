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


## December 2026 technology review (research baseline)

This section records candidates found in the December 11, 2026 review. It is a shortlist for engineering evaluation, not a claim that these models are already integrated or that every model is permissively licensed.

| Candidate | Intended RAINYVID use | Decision / constraints |
|---|---|---|
| [NVlabs SANA-Video 2.5](https://github.com/NVlabs/SANA) | Text/image-to-video candidate with synchronized stereo audio; compare 4/8-step checkpoints | Evaluate as an optional GPU shot backend. Verify exact checkpoint license, VRAM, Windows support and quality before bundling. |
| [Lightricks LTX-2.5](https://github.com/Lightricks/LTX-Video) | Image-to-video, keyframe animation, video extension and transformation | Primary video-model benchmark candidate alongside SANA. Do not assume the largest checkpoint fits 8 GB VRAM. |
| [nihui/h3-ncnn-vulkan](https://github.com/nihui/h3-ncnn-vulkan) | Standalone Vulkan local video + stereo-audio generation path | Experimental low-runtime candidate; verify the actual model weights, supported GPU/driver, output quality, disk size and reproducibility. Keep isolated behind an adapter. |
| [hao-ai-lab/FastVideo](https://github.com/hao-ai-lab/fastvideo) | Accelerated inference and post-training backend for supported video models | Use only where a supported model/hardware combination gives measured gains. Its newest optimizations may target high-end GPUs and must not be assumed to help RTX 4060. |
| [OpenMOSS MOSS-TTS](https://github.com/OpenMOSS/MOSS-TTS) | Long-form narration, multi-speaker dialogue, voice design and sound effects | Evaluate Nano for low-resource local use and larger models for optional high-memory systems. Mongolian quality/language support must be tested; retain current Mongolian VITS as fallback until passed. |
| [OpenMOSS MOVA](https://github.com/OpenMOSS/MOVA) | Joint video/audio generation and lip-sync research | Optional high-resource research adapter only; not a default 8 GB GPU dependency. |
| Vidu S3 | Avatar and video-editing research candidate | Treat as open-weight until code, checkpoint license and redistribution terms are independently confirmed. Large Pro variants are not consumer-PC defaults. |
| Mistral multimodal embeddings / Clipstral | Local semantic indexing of clips, frames and multilingual prompts | Evaluate for asset search and shot retrieval, not video generation. Confirm official repository, license and checkpoint availability before implementation. |

### Hardware-aware product policy

- The base offline installation remains fully usable without generative-video model weights: procedural Blender/HyperFrames motion graphics, current Mongolian VITS, Kokoro, faster-whisper and FFmpeg remain the reliable baseline.
- RTX 4060 8 GB / 16 GB system RAM is the minimum reference profile for optional GPU experimentation, not a promise that every video model will run. Start with short low-resolution clips, quantization/offload where supported, one model at a time and strict VRAM/RAM limits.
- CPU-only users retain the complete deterministic editing/render/export path. Never block project creation or export on a diffusion model.
- Separate optional model packs from the base installer. Show model download size, license, expected memory, measured generation speed and offline status before installation.
- Do not market procedural motion graphics as photorealistic text-to-video. Label each backend honestly: procedural, 2.5D, 3D, image-to-video or text-to-video.

### Mandatory integration gates

1. Confirm upstream repository identity, immutable release/commit and model-card provenance.
2. Audit code, checkpoint, tokenizer, VAE, voice/data and redistribution licenses independently; open weights do not automatically mean OSI-open-source or commercial redistribution rights.
3. Build a Windows 11 adapter prototype with no cloud/API dependency and deterministic model discovery.
4. Run a standard benchmark on the same RTX 4060 / 16 GB machine: 5-second 512p/720p clip, peak VRAM/RAM, generation time, startup time, output quality, crash rate and thermal/power behavior.
5. Test Mongolian speech separately with native-speaker review for pronunciation, prosody, names and punctuation.
6. Promote a candidate to the installer only after offline install, inference, export, uninstall/reinstall and license checks pass.

### December 2026 source notes

- SANA repository release notes identify SANA-Video 2.5 as a December 2026 release with training/inference code, base and 4/8-step models.
- LTX-Video repository identifies LTX-2.5 as its August 2026 release and documents image-to-video, keyframe and video extension workflows.
- The h3-ncnn-vulkan December 1, 2026 release report describes a Vulkan-based standalone local video/stereo-audio executable; this remains a new project and needs direct reproducibility testing.
- MOSS-TTS repository documents Nano, long-form, multi-speaker and real-time model variants; language coverage must be verified rather than inferred.
- FastVideo repository documents accelerated inference support for selected models and hardware; optimization claims are backend/model specific.


## Multilingual product requirements

RAINYVID is an international multilingual studio. Language support is a first-class project capability, not a UI-only translation.

### Language layers

1. **UI localization:** translated menus, dialogs, settings, onboarding, accessibility labels and help. Store strings in locale catalogs; do not hard-code user-facing copy.
2. **Script and storyboard:** preserve the user's input language, generate scene descriptions in the selected target language, and allow per-project language selection.
3. **Speech recognition:** use faster-whisper language detection and transcription where supported; expose manual language override and confidence.
4. **Translation:** use an optional local translation backend such as Meta SeamlessM4T v2 where its exact direction is supported; preserve names, terminology, punctuation and speaker attribution. Translation output must be editable.
5. **Speech synthesis / dubbing:** use capability-discovered TTS adapters. MOSS-TTS v1.5 lists 31 languages; XTTS-v2 lists 16 but has a Coqui Public Model License, so it is not automatically suitable for commercial redistribution. Keep Mongolian VITS as the Mongolian fallback until alternatives pass native-speaker QA.
6. **Subtitles:** generate SRT/VTT/ASS with Unicode normalization, language-specific line breaking, RTL support, timing correction and selectable fonts. Use Noto families with verified glyph coverage; include Mongolian Cyrillic and traditional Mongolian script only after font and shaping tests.
7. **Localized exports:** create multiple language versions from one timeline, with independent voice, subtitle, title and text layers while reusing visuals and music.

### Initial language targets

- Tier 1 UI and end-to-end QA: Mongolian, English, Simplified Chinese, Japanese, Korean, Russian, Spanish, French, German, Portuguese, Arabic, Hindi, Turkish, Thai, Vietnamese and Indonesian.
- Tier 2 expand UI and subtitle support using locale catalogs and fonts.
- TTS/translation support must be shown per model and per language direction. Never label all Tier 1 languages as voice-supported unless that exact model has passed pronunciation and naturalness QA.

### Runtime architecture

- Define a versioned `LanguageCapability` registry with BCP-47 language tags, scripts, RTL flag, supported tasks (ASR, translation in/out, TTS, voice conversion), model ID/revision, license and hardware profile.
- At startup, discover installed language packs and expose only capabilities that are actually available.
- Keep text generation, translation, ASR and TTS as separate adapters; do not pretend a speech recognition model is a speech synthesis model.
- Add language-pack manager with download/import, SHA-256 verification, disk-space estimate, license display, offline status and uninstall.
- Use language-aware typography: Unicode NFC normalization, shaping, bidi layout for RTL, fallback fonts and per-language subtitle presets.
- Support per-track language and speaker metadata so dialogue can mix languages and voices in one project.

### Acceptance tests

- Automated locale completeness and missing-key checks.
- Sample-script round trip for each Tier 1 language, including punctuation, numerals, names and mixed-language text.
- ASR WER/CER and translation review on fixed multilingual fixtures.
- TTS native-speaker evaluation for pronunciation, prosody, intelligibility and long-form stability.
- Subtitle timing, RTL, CJK wrapping, Mongolian Cyrillic and font-glyph rendering checks.
- Export at least two language versions from one project without changing the source timeline.
- Offline test confirms installed language packs continue working with network disabled.

### Verified model references (December 2026 review)

- MOSS-TTS v1.5 model card lists 31 languages, including Hindi, Thai, Vietnamese, Tagalog, Malay, Dutch and Finnish; confirm the selected checkpoint's own model card and license before packaging.
- Meta SeamlessM4T v2 supports multilingual speech/text input and output with task/direction-specific coverage; it is a translation/speech model, not a universal TTS replacement.
- Whisper/faster-whisper supports multilingual transcription including Mongolian, but transcription coverage does not imply Mongolian TTS support.
- XTTS-v2 lists 16 languages and carries the Coqui Public Model License; exclude from commercial bundled defaults unless legal review explicitly approves the intended distribution and use.
