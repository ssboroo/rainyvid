import gc
import json
import os
import re
from tempfile import TemporaryDirectory
import uuid
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from lyrics import router as lyrics_router


OUTPUT_DIR = Path(os.getenv("AUDIO_OUTPUT_DIR", "/data/audio"))
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="RAINYVID Open Speech and Lyrics Worker", version="0.2.0")
app.include_router(lyrics_router)
kokoro_pipelines = {}
mongolian_synth = None
mongolian_speakers = []

def get_mongolian():
    global mongolian_synth, mongolian_speakers
    if mongolian_synth is None:
        kokoro_pipelines.clear()
        gc.collect()
        from huggingface_hub import hf_hub_download
        from TTS.utils.synthesizer import Synthesizer
        repo = "Bokhbat/mongolian-vits-tts"
        revision = "61ec0fb022be472719954a2ee29949da33c32cfd"
        model = hf_hub_download(repo, "best_model.pth", revision=revision)
        config = hf_hub_download(repo, "config.json", revision=revision)
        speakers = hf_hub_download(repo, "speakers.pth", revision=revision)
        # Coqui initializes the speaker manager from the config, whose
        # training paths do not exist on an installed system.
        settings = json.loads(Path(config).read_text(encoding="utf-8"))
        settings["speakers_file"] = speakers
        settings["model_args"]["speakers_file"] = speakers
        with TemporaryDirectory() as directory:
            runtime_config = Path(directory) / "config.json"
            runtime_config.write_text(json.dumps(settings), encoding="utf-8")
            synth = Synthesizer(model, str(runtime_config), speakers, use_cuda=False)
        speaker_names = list(synth.tts_model.speaker_manager.speaker_names or [])
        if not speaker_names:
            raise RuntimeError("Mongolian VITS model has no speaker metadata")
        mongolian_speakers = speaker_names
        mongolian_synth = synth
    return mongolian_synth

@app.get("/v1/voices")
def list_mongolian_voices():
    get_mongolian()
    return {"ok": True, "language": "mn", "engine": "Mongolian VITS CPU", "voices": [{"id": f"speaker_{i}", "label": f"Монгол хоолой {i + 1:02d}"} for i, _ in enumerate(mongolian_speakers)]}
KOKORO_LANGS = {
    "en": ("a", "af_heart"),
    "zh": ("z", "zf_xiaobei"),
}

class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)
    language: str = Field(min_length=2, max_length=48)
    voice: str | None = None
    format: str = Field(default="wav", pattern="^wav$")

def get_kokoro(language: str):
    global mongolian_synth, mongolian_speakers
    import sys
    import types
    # Kokoro imports misaki.espeak even for English/Mandarin. Stub that
    # optional GPL backend before importing KPipeline; supported languages below
    # use misaki's native G2P implementations and do not load a GPL library.
    if "misaki.espeak" not in sys.modules:
        espeak_stub = types.ModuleType("misaki.espeak")
        def _espeak_disabled(*args, **kwargs):
            raise RuntimeError("eSpeak backend is intentionally disabled in the MIT speech worker")
        espeak_stub.EspeakFallback = _espeak_disabled
        espeak_stub.EspeakG2P = _espeak_disabled
        sys.modules["misaki.espeak"] = espeak_stub
    from kokoro import KPipeline
    code, default_voice = KOKORO_LANGS[language.lower()]
    if mongolian_synth is not None:
        mongolian_synth = None
        mongolian_speakers = []
        gc.collect()
    if code not in kokoro_pipelines:
        kokoro_pipelines.clear()
        gc.collect()
        pipeline = KPipeline(lang_code=code, device="cpu")
        if code == "a":
            from misaki import en
            pipeline.g2p = en.G2P(trf=False, british=False, fallback=None, unk="")
        kokoro_pipelines[code] = pipeline
    return kokoro_pipelines[code], default_voice


@app.get("/health")
def health():
    return {"ok": True, "service": "open-tts", "kokoro_languages": sorted(KOKORO_LANGS), "voice_library": "/v1/voices", "mongolian_model": "Bokhbat/mongolian-vits-tts"}

@app.post("/v1/speech/synthesize")
def synthesize(request: SpeechRequest):
    language = request.language.lower()
    job_id = uuid.uuid4().hex
    output = OUTPUT_DIR / f"{job_id}.wav"
    try:
        if language in {"mn", "mongolian"}:
            synth = get_mongolian()
            speaker_index = 0
            if request.voice and request.voice.startswith("speaker_"):
                try:
                    speaker_index = int(request.voice.split("_", 1)[1])
                except ValueError:
                    raise HTTPException(400, "Invalid Mongolian speaker id")
            if speaker_index < 0 or speaker_index >= len(mongolian_speakers):
                raise HTTPException(400, "Mongolian speaker id is out of range")
            audio = synth.tts(request.text, speaker_name=mongolian_speakers[speaker_index])
            sample_rate = 22050
        elif language in KOKORO_LANGS:
            pipeline, default_voice = get_kokoro(language)
            voice = request.voice if request.voice and request.voice not in {"default", "speaker_0"} else default_voice
            chunks = [audio for _, _, audio in pipeline(request.text, voice=voice, speed=1.0)]
            if not chunks:
                raise RuntimeError("TTS produced no audio")
            audio = np.concatenate(chunks)
            sample_rate = 24000
        else:
            raise HTTPException(400, f"Unsupported language: {request.language}")
        sf.write(str(output), audio, sample_rate)
        return {"ok": True, "job_id": job_id, "audio_url": f"/v1/audio/{job_id}", "sample_rate": sample_rate, "format": "wav"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, str(exc)[:1000]) from exc

@app.get("/v1/audio/{job_id}")
def get_audio(job_id: str):
    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        raise HTTPException(404, "Audio is not ready")
    path = OUTPUT_DIR / f"{job_id}.wav"
    if not path.exists():
        raise HTTPException(404, "Audio is not ready")
    return FileResponse(path, media_type="audio/wav", filename=f"rainyvid-{job_id}.wav")
