"""Isolated Python 3.12 OronTTS/F5-TTS CPU worker.

Kept separate from Coqui TTS 0.22 because their supported Python versions do
not overlap. This service binds to loopback in the desktop distribution.
"""
import os
import tempfile
from pathlib import Path

import soundfile as sf
from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from huggingface_hub import hf_hub_download

app = FastAPI(title="RAINYVID OronTTS CPU Worker", version="1.0.0")
_engine = None
_assets = None


def get_engine():
    global _engine, _assets
    if _engine is None:
        from f5_tts.api import F5TTS
        _assets = {
            "checkpoint": hf_hub_download("btsee/oron-tts", "model.safetensors"),
            "vocab": hf_hub_download("btsee/oron-tts", "vocab.txt"),
            "male_audio": hf_hub_download("btsee/oron-tts", "voices/male.wav"),
            "male_text": hf_hub_download("btsee/oron-tts", "voices/male.txt"),
            "female_audio": hf_hub_download("btsee/oron-tts", "voices/female.wav"),
            "female_text": hf_hub_download("btsee/oron-tts", "voices/female.txt"),
        }
        _engine = F5TTS(
            model="F5TTS_v1_Base",
            ckpt_file=_assets["checkpoint"],
            vocab_file=_assets["vocab"],
            use_ema=False,
            device="cpu",
        )
    return _engine, _assets


@app.get("/health")
def health():
    return {"ok": True, "service": "oron-tts-cpu", "python_runtime": "3.12+", "device": "cpu"}


@app.post("/v1/speech/synthesize")
async def synthesize(
    background_tasks: BackgroundTasks,
    text: str = Form(...),
    voice: str = Form("male"),
    reference_text: str = Form(""),
    reference_audio: UploadFile | None = File(None),
):
    if not text.strip() or len(text) > 12000:
        raise HTTPException(400, "Text must contain 1–12000 characters")
    if voice not in {"male", "female", "oron_male", "oron_female"}:
        raise HTTPException(400, "Unsupported OronTTS voice")
    temporary = []
    try:
        from oron_tts.text import MongolianNormalizer
        engine, assets = get_engine()
        if reference_audio is not None:
            suffix = Path(reference_audio.filename or "reference.wav").suffix or ".wav"
            handle = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
            ref_path = Path(handle.name)
            temporary.append(ref_path)
            reference_bytes = await reference_audio.read(25 * 1024 * 1024 + 1)
            if len(reference_bytes) > 25 * 1024 * 1024:
                raise HTTPException(413, "Reference audio must be 25 MB or smaller")
            handle.write(reference_bytes)
            handle.close()
            ref_text = reference_text.strip()
            if not ref_text:
                raise HTTPException(400, "Reference transcript is required for voice cloning")
        else:
            selected = "female" if voice in {"female", "oron_female"} else "male"
            ref_path = Path(assets[f"{selected}_audio"])
            ref_text = Path(assets[f"{selected}_text"]).read_text("utf-8").strip()

        normalized = MongolianNormalizer().normalize(text, strict=True)
        wav, sample_rate, _ = engine.infer(
            ref_file=str(ref_path),
            ref_text=ref_text,
            gen_text=normalized,
            nfe_step=32,
            cfg_strength=2.0,
            sway_sampling_coef=-1.0,
            seed=0,
        )
        handle = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        output = Path(handle.name)
        handle.close()
        sf.write(str(output), wav, sample_rate)
        background_tasks.add_task(output.unlink, missing_ok=True)
        return FileResponse(output, media_type="audio/wav", filename="rainyvid-oron.wav")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"OronTTS synthesis failed: {str(exc)[:500]}") from exc
    finally:
        for path in temporary:
            path.unlink(missing_ok=True)
