# RAINYVID open-source integration architecture

RAINYVID composes capabilities through adapters; it does not copy full third-party applications.

| Project | RAINYVID role | Status |
|---|---|---|
| [HyperFrames](https://github.com/heygen-com/hyperframes) | HTML/CSS motion graphics and deterministic MP4 render | Local CLI adapter added; install separately |
| [Phrasync](https://github.com/jaydemks/phrasync) | Word/phrase timing and lyric editing workflow | Existing faster-whisper + RapidFuzz worker provides native alignment; no Phrasync source copied |
| [Reelwright](https://kuan-ai.com/reelwright) | Storyboard → narration → captions → render | Native production stage contract; Mongolian VITS remains RAINYVID voice |
| [OpenChatCut](https://github.com/0xsline/OpenChatCut) | Multi-track timeline editor concepts | Native timeline schema and FFmpeg audio mixer; no AGPL source copied |
| [Videos-ai / OpenMontage](https://github.com/gi-pin/Videos-ai) | Multi-stage tool orchestration pattern | Native stage contract; external paid model providers are not enabled |

## Local prerequisites
- Node.js 22.19+
- FFmpeg on PATH
- HyperFrames CLI: `npm install -g hyperframes`
- Python renderer dependencies
- Blender is optional and remains CPU-only when selected.

HyperFrames runs without its `--gpu` option. The adapter sets software-rendering environment hints. Verify the host with `hyperframes doctor`.

## Select a backend
- `VIDEO_RENDER_BACKEND=hyperframes` — HTML/CSS motion graphics, titles and lyric overlays.
- `VIDEO_RENDER_BACKEND=blender` — procedural 3D environments with Cycles CPU.
- `VIDEO_RENDER_BACKEND=pillow` — lightweight fallback.

Pillow remains the default until HyperFrames is explicitly installed and selected.

## Licensing
- HyperFrames: Apache-2.0.
- Phrasync and Reelwright: Apache-2.0.
- OpenChatCut: AGPL-3.0. No OpenChatCut source is vendored; review AGPL obligations before linking/distributing a modified service.
- Videos-ai/OpenMontage: verify the exact upstream revision's license and dependency provenance before copying source/assets.

RAINYVID's MIT license applies to RAINYVID-authored code only; it does not relicense third-party projects, model weights, voices, fonts, media or music.
