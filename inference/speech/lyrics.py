"""CPU-only lyric timing worker using faster-whisper word timestamps.

Known lyrics are matched monotonically against ASR words. This is an assisted
alignment, not a guarantee of perfect sung-word boundaries; the editor should
allow manual correction, especially for rap, backing vocals and long vowels.
"""
from __future__ import annotations

import re
import tempfile
import threading
import unicodedata
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from rapidfuzz.fuzz import ratio

router = APIRouter()
_models: dict[str, Any] = {}
_model_lock = threading.Lock()


def _normalise(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold().replace("ё", "е")
    return re.sub(r"[^\\wа-яөү]", "", value, flags=re.IGNORECASE)


def _get_model(name: str):
    with _model_lock:
        if name not in _models:
            from faster_whisper import WhisperModel
            _models[name] = WhisperModel(
                name, device="cpu", compute_type="int8",
                cpu_threads=max(1, min(16, int(__import__("os").getenv("ASR_CPU_THREADS", "4"))))
            )
        return _models[name]


def _match_lyrics(lines: list[str], transcript_words: list[dict[str, Any]]):
    lyric_tokens = [(line_index, token_index, token)
                    for line_index, line in enumerate(lines)
                    for token_index, token in enumerate(line.split())]
    asr = transcript_words
    cursor = 0
    matched: list[dict[str, Any]] = []
    for line_index, token_index, token in lyric_tokens:
        target = _normalise(token)
        if not target:
            continue
        best_index, best_score = None, 0
        # Monotonic local search avoids matching repeated choruses backwards.
        for index in range(cursor, min(len(asr), cursor + 10)):
            candidate = _normalise(asr[index]["word"])
            score = ratio(target, candidate) if candidate else 0
            if score > best_score:
                best_index, best_score = index, score
        if best_index is not None and best_score >= 55:
            item = asr[best_index]
            matched.append({
                "line_index": line_index, "token_index": token_index,
                "text": token, "start": round(float(item["start"]), 3),
                "end": round(float(item["end"]), 3),
                "matched_asr": item["word"], "match_score": round(best_score, 1)
            })
            cursor = best_index + 1
    return matched


@router.post("/v1/lyrics/align")
async def align_lyrics(
    audio: UploadFile = File(...),
    lyrics: str = Form(...),
    language: str = Form("mn"),
    model: str = Form("small"),
):
    if not lyrics.strip() or len(lyrics) > 30000:
        raise HTTPException(400, "Lyrics must contain 1–30000 characters")
    if model not in {"tiny", "base", "small", "medium", "large-v3-turbo"}:
        raise HTTPException(400, "Unsupported faster-whisper model")
    suffix = Path(audio.filename or "audio.wav").suffix[:10] or ".wav"
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
            temp_path = Path(handle.name)
            while chunk := await audio.read(1024 * 1024):
                handle.write(chunk)
        recognizer = _get_model(model)
        segments, info = recognizer.transcribe(
            str(temp_path), language=None if language == "auto" else language,
            word_timestamps=True, vad_filter=False, beam_size=1,
            condition_on_previous_text=False
        )
        transcript_words = []
        for segment in segments:
            for word in (segment.words or []):
                transcript_words.append({
                    "word": word.word.strip(), "start": word.start, "end": word.end
                })
        lyric_lines = [line.strip() for line in lyrics.splitlines() if line.strip()]
        matched = _match_lyrics(lyric_lines, transcript_words)
        output_lines = []
        lrc_lines = []
        for index, line in enumerate(lyric_lines):
            words = [item for item in matched if item["line_index"] == index]
            start = words[0]["start"] if words else None
            end = words[-1]["end"] if words else None
            output_lines.append({
                "text": line, "start": start, "end": end, "words": words,
                "needs_review": not words or len(words) < max(1, len(line.split()) * 0.6)
            })
            if start is not None:
                minutes = int(start // 60)
                seconds = start - minutes * 60
                lrc_lines.append(f"[{minutes:02d}:{seconds:05.2f}]{line}")
        return {
            "ok": True, "engine": "faster-whisper-cpu-int8 + monotonic-fuzzy-lyrics-match",
            "language": info.language, "language_probability": round(info.language_probability, 3),
            "model": model, "review_required": any(line["needs_review"] for line in output_lines),
            "lines": output_lines, "words": matched, "lrc": "\\n".join(lrc_lines),
            "transcript_word_count": len(transcript_words),
            "matched_lyric_word_count": len(matched)
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Lyric alignment failed: {str(exc)[:500]}") from exc
    finally:
        if temp_path:
            temp_path.unlink(missing_ok=True)
