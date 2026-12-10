import os
import uuid
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from lyrics import router as lyrics_router
from voices import router as voices_router, synthesize_cloned, synthesize_oron

OUTPUT_DIR = Path(os.getenv("AUDIO_OUTPUT_DIR", "/data/audio"))
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="RAINYVID Open Speech and Lyrics Worker", version="0.2.0")
app.include_router(lyrics_router)
app.include_router(voices_router)
kokoro_pipelines = {}
mongolian_synth = None
mongolian_speaker = None

KOKORO_LANGS = {
    "en": ("a", "af_heart"), "en-us": ("a", "af_heart"), "en-gb": ("b", "bf_emma"),
    "es": ("e", "ef_dora"), "fr": ("f", "ff_siwis"), "hi": ("h", "hf_alpha"),
    "it": ("i", "if_sara"), "pt": ("p", "pf_dora"), "ja": ("j", "jf_alpha"), "zh": ("z", "zf_xiaobei"), "zh-cn": ("z", "zf_xiaobei")
}

class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)
    language: str = Field(min_length=2, max_length=48)
    voice: str | None = None
    format: str = Field(default="wav", pattern="^(wav|mp3|ogg)$")
    voice_profile_id: str | None = None

def get_kokoro(language: str):
    from kokoro import KPipeline
    code, default_voice = KOKORO_LANGS[language.lower()]
    if code not in kokoro_pipelines:
        kokoro_pipelines[code] = KPipeline(lang_code=code)
    return kokoro_pipelines[code], default_voice

def get_mongolian():
    global mongolian_synth, mongolian_speaker
    if mongolian_synth is None:
        from huggingface_hub import hf_hub_download
        from TTS.utils.synthesizer import Synthesizer
        repo = "Bokhbat/mongolian-vits-tts"
        model = hf_hub_download(repo, "best_model.pth")
        config = hf_hub_download(repo, "config.json")
        speakers = hf_hub_download(repo, "speakers.pth")
        mongolian_synth = Synthesizer(model, config, speakers, use_cuda=False)
        names = mongolian_synth.tts_model.speaker_manager.speaker_names
        mongolian_speaker = names[0] if names else None
    return mongolian_synth

@app.get("/health")
def health():
    return {"ok": True, "service": "open-tts", "kokoro_languages": sorted(KOKORO_LANGS), "voice_library": "/v1/voices", "mongolian_model": "Bokhbat/mongolian-vits-tts"}

@app.post("/v1/speech/synthesize")
def synthesize(request: SpeechRequest):
    language = request.language.lower()
    job_id = uuid.uuid4().hex
    output = OUTPUT_DIR / f"{job_id}.wav"
    try:
        if request.voice_profile_id:
            sample_rate = synthesize_cloned(request.text, language, request.voice_profile_id, output)
            audio = sf.read(str(output), dtype="float32")[0]
        elif language in {"mn", "mongolian"} and request.voice in {"oron_male", "oron_female"}:
            sample_rate = synthesize_oron(request.text, output, voice=request.voice)
            audio = sf.read(str(output), dtype="float32")[0]
        elif language in {"mn", "mongolian"}:
            synth = get_mongolian()
            audio = synth.tts(request.text, speaker_name=mongolian_speaker)
            sample_rate = 22050
        elif language in KOKORO_LANGS:
            pipeline, default_voice = get_kokoro(language)
            voice = request.voice if request.voice and request.voice != "default" else default_voice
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
    path = OUTPUT_DIR / f"{job_id}.wav"
    if not path.exists():
        raise HTTPException(404, "Audio is not ready")
    return FileResponse(path, media_type="audio/wav", filename=f"rainyvid-{job_id}.wav")
