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


@router.get("/v1/voices")
def list_voices():
    return {
        "ok": True,
        "languages": {
            "mn": {"label": "Монгол", "engine": "Mongolian VITS", "cloning": False, "note": "Монгол VITS checkpoint-ийн дэмждэг суурь хоолой."},
            "kokoro": {"label": "Олон хэл", "engine": "Kokoro", "cloning": False, "languages": ["en", "en-us", "en-gb", "es", "fr", "hi", "it", "pt", "ja", "zh"]}
        },
        "clone_engine": {"id": "xtts-v2", "languages": XTTS_LANGUAGES, "status": "optional-local", "license": "Coqui Public Model License; review terms before commercial redistribution"},
        "profiles": [{k: p[k] for k in ("id", "name", "language", "engine", "created_at")} for p in _profiles()]
    }


@router.post("/v1/voices/clone")
async def create_voice_profile(
    audio: UploadFile = File(...),
    name: str = Form(...),
    language: str = Form("en"),
    consent: bool = Form(False),
):
    if not consent:
        raise HTTPException(400, "Explicit speaker consent is required")
    if not name.strip() or len(name) > 64:
        raise HTTPException(400, "Voice profile name must be 1–64 characters")
    if language not in XTTS_LANGUAGES:
        raise HTTPException(400, "XTTS-v2 does not support this language; Mongolian voice cloning is not available in this engine")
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
        profile = {"id": profile_id, "name": name.strip(), "language": language, "engine": "xtts-v2", "audio_file": destination.name, "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()}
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
    if language not in XTTS_LANGUAGES or language != profile["language"]:
        raise HTTPException(400, "Cloned voice must be synthesized in the profile's supported language")
    reference = VOICE_DIR / profile["audio_file"]
    if not reference.is_file():
        raise HTTPException(404, "Voice reference audio is missing")
    try:
        get_xtts().tts_to_file(text=text, speaker_wav=str(reference), language=language, file_path=str(output))
        return 24000
    except Exception as exc:
        raise HTTPException(500, f"XTTS voice synthesis failed: {str(exc)[:400]}") from exc
