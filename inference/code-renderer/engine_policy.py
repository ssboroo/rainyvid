"""Adaptive renderer selection: maximize quality within measured local resource limits.

This policy uses only the Python standard library and never imports GPU frameworks.
Optional renderers are selected only when their executables are actually available.
"""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path
from typing import Any


def available_memory_bytes() -> int | None:
    """Best-effort available RAM, with no third-party dependency."""
    try:
        if sys.platform == "win32":
            import ctypes
            from ctypes import wintypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", wintypes.DWORD), ("dwMemoryLoad", wintypes.DWORD),
                    ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            status = MEMORYSTATUSEX()
            status.dwLength = ctypes.sizeof(status)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
                return int(status.ullAvailPhys)
        if hasattr(os, "sysconf"):
            return int(os.sysconf("SC_AVPHYS_PAGES") * os.sysconf("SC_PAGE_SIZE"))
    except (OSError, ValueError, AttributeError):
        pass
    return None


def _executable(env_name: str, fallback: str) -> str | None:
    configured = os.getenv(env_name)
    if configured and Path(configured).is_file():
        return configured
    return shutil.which(fallback)


def profile_settings(profile: str) -> dict[str, Any]:
    """Concrete quality/compute controls consumed by each render backend."""
    profiles = {
        "eco": {"samples": 8, "ffmpeg_preset": "ultrafast", "crf": 22, "jpeg_quality": 82},
        "balanced": {"samples": 16, "ffmpeg_preset": "veryfast", "crf": 20, "jpeg_quality": 88},
        "quality": {"samples": 32, "ffmpeg_preset": "medium", "crf": 18, "jpeg_quality": 92},
    }
    return dict(profiles.get(profile, profiles["balanced"]))


def select_engine(request: dict[str, Any], configured_backend: str = "auto") -> dict[str, Any]:
    """Choose a renderer using project intent, profile and real local capabilities."""
    cpu_count = max(1, os.cpu_count() or 1)
    available_ram = available_memory_bytes()
    profile = request.get("compute_profile", "auto")
    project_type = str(request.get("project_type", "story")).lower()
    prompt = " ".join([
        str(request.get("prompt", "")),
        str(request.get("title", "")),
        str(request.get("style", "")),
        " ".join(str(x) for x in request.get("keywords", [])),
    ]).lower()

    blender = _executable("BLENDER_BIN", "blender")
    hyperframes = _executable("HYPERFRAMES_BIN", "hyperframes")

    if profile == "auto":
        if available_ram is not None and available_ram < 3 * 1024**3:
            profile = "eco"
        elif cpu_count <= 4 or (available_ram is not None and available_ram < 6 * 1024**3):
            profile = "balanced"
        else:
            profile = "quality"

    if configured_backend not in {"", "auto"}:
        backend = configured_backend
        reason = "Explicit backend setting"
    elif project_type in {"lyrics", "music", "advert", "explainer", "visualizer"} and hyperframes:
        backend = "hyperframes"
        reason = "Motion-graphics project; HTML/CSS renderer avoids full 3D frame rendering"
    elif blender and ((request.get("scene") or {}).get("environment", "auto") != "auto" or any(term in prompt for term in (
        "cinematic", "mountain", "mountains", "forest", "desert", "ocean",
        "space", "landscape", "3d", "уул", "ой", "цөл", "далай", "сансар",
    ))):
        backend = "blender"
        reason = "Environment-heavy shot; Blender scene backend is available"
    elif hyperframes and project_type in {"story", "short", "documentary"}:
        backend = "hyperframes"
        reason = "Storyboard motion-graphics fallback; no Blender scene requirement"
    else:
        backend = "pillow"
        reason = "Lightweight always-available CPU fallback"

    workers = 1 if profile == "eco" else min(2, cpu_count) if profile == "balanced" else min(4, max(1, cpu_count - 1))
    if available_ram is not None:
        if available_ram < 4 * 1024**3:
            workers = 1
        elif available_ram < 8 * 1024**3:
            workers = min(workers, 2)

    return {
        "backend": backend,
        "profile": profile,
        "workers": workers,
        "cpu_count": cpu_count,
        "available_ram_bytes": available_ram,
        "reason": reason,
        "gpu_required": False,
        "render_settings": profile_settings(profile),
    }
