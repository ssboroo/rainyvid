"""Local voice library with OronTTS Mongolian and XTTS multilingual cloning.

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
import httpx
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


def synthesize_oron(text: str, output: Path, voice: str = "male", reference_audio: str | None = None, reference_text: str | None = None):
    """Delegate OronTTS to its isolated Python 3.12 worker."""
    endpoint = os.getenv("ORON_WORKER_URL", "http://127.0.0.1:8103/v1/speech/synthesize")
    data = {
        "text": text,
        "voice": "female" if voice in {"female", "oron_female"} else "male",
        "reference_text": reference_text or "",
    }
    try:
        if reference_audio:
            with open(reference_audio, "rb") as source:
                response = httpx.post(
                    endpoint,
                    data=data,
                    files={"reference_audio": (Path(reference_audio).name, source, "audio/wav")},
                    timeout=600.0,
                )
        else:
            response = httpx.post(endpoint, data=data, timeout=600.0)
        response.raise_for_status()
        output.write_bytes(response.content)
        return sf.info(str(output)).samplerate
    except httpx.HTTPError as exc:
        raise RuntimeError(f"OronTTS local worker failed: {str(exc)[:400]}") from exc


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
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Voice synthesis failed: {str(exc)[:400]}") from exc
