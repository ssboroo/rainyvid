# RAINYVID offline third-party license inventory

This inventory is copied into the Windows installer beside the bundled assets. Keep exact upstream license files and notices with each redistributed component.

## AI model weights

| Component | Purpose | Declared license | Upstream |
|---|---|---|---|
| Mongolian VITS (Bokhbat/mongolian-vits-tts) | Mongolian multi-speaker TTS, 78 preset speakers | Apache-2.0 | https://huggingface.co/Bokhbat/mongolian-vits-tts |
| Kokoro-82M (hexgrad/Kokoro-82M) | Multilingual preset TTS | Apache-2.0 | https://huggingface.co/hexgrad/Kokoro-82M |
| faster-whisper small (Systran/faster-whisper-small) | CPU speech recognition / lyric alignment | MIT | https://huggingface.co/Systran/faster-whisper-small |

Recheck model cards and license texts at release time. Preserve attribution, license notices, model cards and upstream NOTICE files.

## Excluded models pending license clarification

OronTTS (btsee/oron-tts) is intentionally not included in the commercial offline bundle. Its model card declares CC-BY-4.0, while its documented F5-TTS base checkpoint is declared CC-BY-NC-4.0 by the upstream F5-TTS project. Do not redistribute OronTTS weights in a commercial product until the rights holder clarifies derivative-weight licensing in writing.

Coqui XTTS-v2 and SWivid F5-TTS base weights are excluded because their model licenses include non-commercial restrictions. RAINYVID therefore provides Apache-licensed Mongolian VITS preset voices and does not advertise voice cloning.

## Runtime and native components

- Coqui TTS inference library: MPL-2.0; https://github.com/coqui-ai/TTS
- Kokoro inference library: Apache-2.0; https://github.com/hexgrad/kokoro
- faster-whisper: MIT; https://github.com/SYSTRAN/faster-whisper
- PyTorch: BSD-style license; https://github.com/pytorch/pytorch
- Blender 4.5.17 portable distribution: GPL-2.0-or-later; source archive https://download.blender.org/source/blender-4.5.17.tar.xz; https://www.blender.org/about/license/
- eSpeak NG 1.52.0 (Kokoro phonemizer): GPL-3.0-or-later for the main program, with additional Apache/BSD/Unicode notices for bundled data/components; https://github.com/espeak-ng/espeak-ng/tree/1.52.0 (the preparation script copies its COPYING text into the installer).
- Microsoft Visual C++ Redistributable: Microsoft redistribution terms apply; https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files
- FFmpeg 9.1 Windows essentials build: GPL-3.0 because it includes libx264. The release preparation script verifies the archive SHA-256, records ffmpeg -version, -L and -buildconf, and includes the FFmpeg GPL text. Corresponding source references: https://github.com/FFmpeg/FFmpeg/commit/74e4393595, https://github.com/GyanD/codexffmpeg and https://code.videolan.org/videolan/x264. Review the exact third-party library versions in the bundled README.txt and provide corresponding source as required; https://ffmpeg.org/legal.html and https://www.gyan.dev/ffmpeg/builds/

## Application distribution

RAINYVID source is MIT. This does not override third-party licenses. Include this inventory, upstream license texts, notices and any GPL source-code offer/materials in the installed licenses directory.
