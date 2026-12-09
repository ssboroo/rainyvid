# RAINYVID Cinematic Engine Architecture

## Product contract
RAINYVID is a code-authored, CPU-first cinematic renderer. It does not generate photorealistic footage from prompts and does not require CUDA or a discrete GPU. Quality comes from authored scene assets, procedural geometry, camera animation, compositing, grading, sound and editorial timing.

## Rendering layers
1. **2.5D baseline:** Python, Pillow and NumPy create deterministic foreground, midground and background layers with camera parallax. FFmpeg encodes H.264 MP4.
2. **True 3D backend:** Blender headless with Cycles CPU for procedural environments, mesh silhouettes, rigged characters, physically based lighting, depth of field, camera animation and render passes. Disable GPU devices explicitly and cap CPU threads. Keep this optional because the runtime is large and CPU path tracing can be slow.
3. **Compositing:** OpenColorIO for repeatable color transforms; OpenImageIO and OpenEXR for image I/O and HDR intermediates. Natron is a reference or optional external compositor, not a lightweight embedded dependency.
4. **Timeline:** OpenTimelineIO is the interchange format to evaluate for multi-track edits, transitions and audio timing. Toucan is a promising software-renderer project to evaluate, subject to maturity and dependency review.
5. **Finishing:** FFmpeg handles encoding, music/narration/SFX mix, fades, ducking, loudness, subtitle burn-in and AAC muxing.

## Scene library
Build reusable environment kits for mountains, forests, deserts, oceans, rivers, snow, storms, sunrise/sunset, old towns, modern skylines, industrial districts, interiors, streets, space, sci-fi corridors, fantasy ruins, historical villages and abstract dreamscapes. Each kit defines depth layers, atmosphere, lighting rigs, camera rails and animated props.

## Character and object animation
Start with layered silhouette rigs and 2.5D cutout animation. Add Blender armatures, keyframes and reusable low-poly rigs in the 3D backend. Composite depth, shadows, fog, particles, glow, motion blur and transitions. Do not claim naturalistic acting until motion libraries and quality tests exist.

## Audio and subtitles
Timeline tracks: music, ambience, spot effects, narration and subtitles. FFmpeg filter graphs handle trim, fades, gain, ducking, stereo mix, AAC mux and subtitle rendering. Speech synthesis remains optional; users can import licensed audio. Track asset provenance and license metadata; do not bundle copyrighted music or voices without redistribution rights.

## Open-source candidates and licensing
| Project | Role | Integration note |
|---|---|---|
| Blender / Cycles | Headless 3D scene creation and CPU rendering | Blender is GPL; distribute its runtime with notices and comply with GPL obligations. The standalone Cycles mirror is Apache-2.0, but Blender integration remains subject to Blender distribution terms. |
| Natron | Node-based compositing and OpenFX reference | GPL-2.0-or-later; better as reference or optional external tool than embedded dependency. |
| Toucan + OpenTimelineIO | Timeline rendering, multi-track edits, transitions and audio | Toucan depends on OTIO, OpenFX, OpenImageIO, OpenColorIO, OpenEXR and FFmpeg. Verify maturity and all dependency licenses before bundling. |
| OpenColorIO | Color management and repeatable looks | BSD-3-Clause. |
| OpenImageIO / OpenEXR | Image I/O and HDR render intermediates | Check each dependency license and binary redistribution requirements. |
| FFmpeg | Encoding, audio mix, subtitles and mux | Build configuration determines LGPL/GPL obligations; ship notices and comply with applicable source/offer requirements. |
| Lumina (Rust) | Deterministic declarative 2D animation research | MIT according to its repository; useful for graphics and titles, not a substitute for true 3D. |

## Windows packaging target
- Electron installer contains the UI, renderer launcher, Python runtime/dependencies, FFmpeg binaries, fonts, scene templates and license notices.
- Blender CPU backend starts as an optional sidecar/downloadable component to avoid an oversized base installer.
- Launch renderer as a managed child process, health-check it, stop it on app exit, and store logs/cache under application data.
- Add CPU thread limits, render presets, disk-space checks, cancellation and resumable job metadata.
- Test on clean Windows 10/11 x64 without Python, Docker, CUDA or developer tools installed.

## Acceptance gates
1. Every environment kit renders a deterministic 5-second preview without missing assets.
2. Dolly, pan, tilt, orbit and parallax have measurable motion without frame jitter.
3. Silhouette rigs preserve proportions and foot contact across keyframes.
4. Alpha, depth ordering, shadows, fog and transitions are validated.
5. Color reference frames match expected transforms within defined tolerances.
6. Narration intelligibility, music ducking, SFX sync, subtitle timing and AAC mux are checked.
7. 1920x1080 and 1080x1920 H.264 exports pass frame-rate, duration, audio-sync and playback tests.
8. Clean Windows install, offline startup, renderer health, render, cancel, export and uninstall pass.

## Current implementation status
Implemented: asynchronous CPU rendering jobs, Pillow preview backend, a Blender headless Cycles CPU backend, JSON scene controls, six procedural 3D environment kits, animated camera keyframes, basic atmosphere and lighting, a compositor glow pass, FFmpeg H.264 output, and 720p/1080p profiles. The Docker worker selects Blender by default; native deployments can set BLENDER_BIN. Cinematic quality selects 1080p.

Not yet implemented or validated: character armatures and naturalistic motion, production-grade physically based asset packs, full OCIO configuration/LUT management, multi-track audio/subtitle mixer, bundled Blender runtime inside the Windows installer, clean-machine Windows packaging, and full end-to-end render acceptance. The 3D environments are procedural/stylized, not photorealistic scanned locations.
