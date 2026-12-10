"""Local voice library and opt-in XTTS reference-voice cloning.

XTTS-v2 supports only its published language list; Mongolian cloning is NOT
claimed here. The Mongolian VITS checkpoint remains the default mn-TTS engine.
Only store reference recordings with explicit speaker consent.
"""
from __future__ import annotations

import json
import os
import subprocess
import tempfile
import uuid
from pathlib import Path

import soundfile as sf
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

router = APIRouter()
VOICE_DIR = Path(os.getenv("VOICE_PROFILE_DIR", "/data/voices"))
VOICE_DIR.mkdir(parents=True, exist_ok=True)
PROFILE_FILE = VOICE_DIR / "profiles.json"
XTTS_LANGUAGES = ["en", "es", "fr", "de", "it", "pt", "pl", "tr", "ru", "nl", "cs", "ar", "zh-cn", "ja", "hu", "ko", "hi"]
XTTS_ENGINE = None
ORON_ENGINE = None
ORON_ASSETS = None


def _profiles():
    if not PROFILE_FILE.exists():
        return []
    try:
        data = json.loads(PROFILE_FILE.read_text("utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def _save_profiles(items):
    temp = PROFILE_FILE.with_suffix(".tmp")
    temp.write_text(json.dumps(items, ensure_ascii=False, indent=2), "utf-8")
    temp.replace(PROFILE_FILE)


def get_voice_profile(profile_id: str):
    return next((p for p in _profiles() if p["id"] == profile_id), None)


def get_xtts():
    global XTTS_ENGINE
    if XTTS_ENGINE is None:
        from TTS.api import TTS
        XTTS_ENGINE = TTS("tts_models/multilingual/multi-dataset/xtts_v2", gpu=False)
    return XTTS_ENGINE


def get_oron():
    global ORON_ENGINE, ORON_ASSETS
    if ORON_ENGINE is None:
        from huggingface_hub import hf_hub_download
        from f5_tts.api import F5TTS
        ORON_ASSETS = {
            "checkpoint": hf_hub_download("btsee/oron-tts", "model.safetensors"),
            "vocab": hf_hub_download("btsee/oron-tts", "vocab.txt"),
            "male_audio": hf_hub_download("btsee/oron-tts", "voices/male.wav"),
            "male_text": hf_hub_download("btsee/oron-tts", "voices/male.txt"),
            "female_audio": hf_hub_download("btsee/oron-tts", "voices/female.wav"),
            "female_text": hf_hub_download("btsee/oron-tts", "voices/female.txt"),
        }
        ORON_ENGINE = F5TTS(model="F5TTS_v1_Base", ckpt_file=ORON_ASSETS["checkpoint"], vocab_file=ORON_ASSETS["vocab"], use_ema=False, device="cpu")
    return ORON_ENGINE, ORON_ASSETS


def synthesize_oron(text: str, output: Path, voice: str = "male", reference_audio: str | None = None, reference_text: str | None = None):
    from oron_tts.text import MongolianNormalizer
    engine, assets = get_oron()
    if reference_audio:
        ref_file = reference_audio
        ref_text = reference_text or ""
    else:
        voice = "female" if voice in {"female", "oron_female"} else "male"
        ref_file = assets[f"{voice}_audio"]
        ref_text = Path(assets[f"{voice}_text"]).read_text("utf-8").strip()
    normalized = MongolianNormalizer().normalize(text, strict=True)
    wav, sample_rate, _ = engine.infer(ref_file=ref_file, ref_text=ref_text, gen_text=normalized, nfe_step=32, cfg_strength=2.0, sway_sampling_coef=-1.0, seed=0)
    sf.write(str(output), wav, sample_rate)
    return sample_rate


@router.get("/v1/voices")
def list_voices():
    return {
        "ok": True,
        "languages": {
            "mn": {"label": "Монгол", "engine": "OronTTS F5-TTS + Mongolian VITS", "cloning": True, "voices": ["male", "female"], "note": "OronTTS-ийн хоёр суурь хоолой болон зөвшөөрөлтэй reference-voice cloning."},
            "kokoro": {"label": "Олон хэл", "engine": "Kokoro", "cloning": False, "languages": ["en", "en-us", "en-gb", "es", "fr", "hi", "it", "pt", "ja", "zh"]}
        },
        "mongolian_clone_engine": {"id": "oron-tts", "voices": ["male", "female", "custom-reference"], "language": "mn", "license": "CC-BY-4.0", "status": "optional-local-cpu"},
        "clone_engine": {"id": "xtts-v2", "languages": XTTS_LANGUAGES, "status": "optional-local", "license": "Coqui Public Model License; review terms before commercial redistribution"},
        "profiles": [{k: p[k] for k in ("id", "name", "language", "engine", "created_at")} for p in _profiles()]
    }


@router.post("/v1/voices/clone")
async def create_voice_profile(
    audio: UploadFile = File(...),
    name: str = Form(...),
    language: str = Form("en"),
    consent: bool = Form(False),
    reference_text: str = Form(""),
):
    if not consent:
        raise HTTPException(400, "Explicit speaker consent is required")
    if not name.strip() or len(name) > 64:
        raise HTTPException(400, "Voice profile name must be 1–64 characters")
    if language not in XTTS_LANGUAGES and language != "mn":
        raise HTTPException(400, "Unsupported voice-cloning language")
    if language == "mn" and (not reference_text.strip() or len(reference_text) > 2000):
        raise HTTPException(400, "Монгол voice clone-д sample бичлэгийн яг текст шаардлагатай")
    suffix = Path(audio.filename or "reference.wav").suffix.lower()
    if suffix not in {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac"}:
        raise HTTPException(400, "Use WAV, MP3, FLAC, OGG or M4A audio")
    profile_id = uuid.uuid4().hex
    destination = VOICE_DIR / f"{profile_id}.wav"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
        source = Path(handle.name)
        size = 0
        try:
            while chunk := await audio.read(1024 * 1024):
                size += len(chunk)
                if size > 25 * 1024 * 1024:
                    raise HTTPException(413, "Voice reference must be 25 MB or smaller")
                handle.write(chunk)
        except Exception:
            source.unlink(missing_ok=True)
            raise
    try:
        converted = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(source), "-ac", "1", "-ar", "24000", str(destination)], capture_output=True, text=True, timeout=45)
        if converted.returncode:
            raise HTTPException(400, "Could not decode audio. Try a WAV, MP3 or FLAC recording.")
        info = sf.info(str(destination))
        if info.duration < 3 or info.duration > 30:
            raise HTTPException(400, "Use a clean 3–30 second voice sample")
        profile = {"id": profile_id, "name": name.strip(), "language": language, "engine": "oron-tts" if language == "mn" else "xtts-v2", "reference_text": reference_text.strip() if language == "mn" else "", "audio_file": destination.name, "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()}
        items = _profiles()
        items.append(profile)
        _save_profiles(items)
        return {"ok": True, "profile": {k: profile[k] for k in ("id", "name", "language", "engine", "created_at")}}
    except HTTPException:
        destination.unlink(missing_ok=True)
        raise
    except Exception as exc:
        destination.unlink(missing_ok=True)
        raise HTTPException(400, f"Could not read reference audio: {str(exc)[:250]}") from exc
    finally:
        source.unlink(missing_ok=True)


@router.delete("/v1/voices/{profile_id}")
def delete_voice_profile(profile_id: str):
    profile = get_voice_profile(profile_id)
    if not profile:
        raise HTTPException(404, "Voice profile not found")
    (VOICE_DIR / profile["audio_file"]).unlink(missing_ok=True)
    _save_profiles([p for p in _profiles() if p["id"] != profile_id])
    return {"ok": True, "deleted": profile_id}


def synthesize_cloned(text: str, language: str, profile_id: str, output: Path):
    profile = get_voice_profile(profile_id)
    if not profile:
        raise HTTPException(404, "Voice profile not found")
    if language != profile["language"]:
        raise HTTPException(400, "Cloned voice must be synthesized in the profile's saved language")
    reference = VOICE_DIR / profile["audio_file"]
    if not reference.is_file():
        raise HTTPException(404, "Voice reference audio is missing")
    try:
        if profile["engine"] == "oron-tts" and language == "mn":
            return synthesize_oron(text, output, reference_audio=str(reference), reference_text=profile.get("reference_text"))
        if profile["engine"] == "xtts-v2" and language in XTTS_LANGUAGES:
            get_xtts().tts_to_file(text=text, speaker_wav=str(reference), language=language, file_path=str(output))
            return 24000
        raise HTTPException(400, "Voice profile engine does not support this language")
    except Exception as exc:
        raise HTTPException(500, f"XTTS voice synthesis failed: {str(exc)[:400]}") from exc
