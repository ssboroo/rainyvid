"""HyperFrames HTML/CSS renderer adapter. Local deterministic render; no cloud API."""
from __future__ import annotations

import html
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any


def _command(args: list[str]) -> list[str]:
    configured = os.getenv("HYPERFRAMES_BIN")
    executable = configured or shutil.which("hyperframes") or shutil.which("npx")
    if not executable:
        raise RuntimeError(
            "HyperFrames CLI not found. Install Node.js >=22.19, FFmpeg, "
            "then run npm install -g hyperframes."
        )
    command = (
        [executable, *args]
        if Path(executable).name.lower().startswith("hyperframes")
        else [executable, "hyperframes", *args]
    )
    if os.name == "nt" and executable.lower().endswith((".cmd", ".bat")):
        return [
            os.getenv("COMSPEC", "cmd.exe"), "/d", "/s", "/c",
            subprocess.list2cmdline(command),
        ]
    return command


def _safe(value: Any, limit: int = 500) -> str:
    return html.escape(str(value or "")[:limit], quote=True)


def _dimensions(request: dict[str, Any]) -> tuple[int, int]:
    """Return the authored canvas size; 720p is a real 720-line canvas."""
    ratio = request.get("aspect_ratio", "16:9")
    resolution = request.get("resolution", "720p")
    if resolution not in {"720p", "1080p"}:
        raise ValueError("resolution must be 720p or 1080p")
    sizes = {
        "720p": {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (720, 720)},
        "1080p": {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080)},
    }
    try:
        return sizes[resolution][ratio]
    except KeyError as exc:
        raise ValueError("aspect_ratio must be 16:9, 9:16, or 1:1") from exc


def build_composition(request: dict[str, Any]) -> str:
    duration = max(3, min(120, int(request.get("duration_seconds", 15))))
    width, height = _dimensions(request)
    beats = request.get("beats") or [{
        "beat": request.get("title", "RAINYVID"),
        "purpose": request.get("prompt", ""),
        "visualDirection": request.get("prompt", ""),
        "durationSeconds": duration,
    }]
    beats = beats[:24]
    total = sum(max(1, int(b.get("durationSeconds", 5))) for b in beats) or duration
    cursor, scenes = 0.0, []
    for index, beat in enumerate(beats):
        span = max(1, int(beat.get("durationSeconds", 5)))
        start, clip_duration = cursor / total * duration, span / total * duration
        title = _safe(beat.get("beat") or request.get("title") or "Scene", 160)
        description = _safe(
            beat.get("visualDirection") or beat.get("purpose") or request.get("prompt", ""),
            700,
        )
        hue = (index * 43 + 205) % 360
        scenes.append(
            f'<section class="clip scene" data-start="{start:.3f}" '
            f'data-duration="{clip_duration:.3f}" data-track-index="0" '
            f'style="--hue:{hue};--start:{start:.3f}s;--span:{clip_duration:.3f}s">'
            f'<div class="orb orb-a"></div><div class="orb orb-b"></div>'
            f'<div class="grain"></div><div class="copy">'
            f'<div class="eyebrow">RAINYVID / {index+1:02d}</div>'
            f'<h1>{title}</h1><p>{description}</p></div></section>'
        )

    lyric_html = []
    for cue in (request.get("lyrics") or [])[:500]:
        text = _safe(cue.get("text", ""), 240)
        start = max(0.0, float(cue.get("start", 0)))
        end = max(start + 0.1, min(float(cue.get("end", start + 2)), duration))
        if not text or start >= duration:
            continue
        lyric_html.append(
            f'<span class="clip lyric" data-start="{start:.3f}" '
            f'data-duration="{end-start:.3f}" data-track-index="1" '
            f'style="--delay:{start:.3f}s;--span:{end-start:.3f}s">{text}</span>'
        )

    page = """<!doctype html><html lang="__LANG__"><head><meta charset="utf-8">
<meta name="viewport" content="width=__WIDTH__,height=__HEIGHT__,initial-scale=1">
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#05070d;color:#fff;font-family:Inter,Arial,sans-serif}
#root{position:relative;width:100%;height:100%;overflow:hidden;background:#05070d}
.scene{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 20% 20%,hsl(var(--hue) 55% 24% / .72),transparent 45%),linear-gradient(135deg,#070b14,#101b2b 55%,#07080d);animation:scene-in var(--span) ease both;animation-delay:var(--start)}
.orb{position:absolute;border-radius:50%;filter:blur(2px);opacity:.45}.orb-a{width:42vw;height:42vw;right:-8vw;top:-15vw;background:radial-gradient(circle at 35% 35%,hsl(var(--hue) 85% 70%),transparent 65%);animation:float 16s ease-in-out infinite alternate}
.orb-b{width:30vw;height:30vw;left:-8vw;bottom:-15vw;background:radial-gradient(circle,hsl(calc(var(--hue) + 70) 80% 60% / .6),transparent 70%);animation:float 21s ease-in-out infinite alternate-reverse}
.copy{position:absolute;left:9%;right:9%;bottom:17%;z-index:3;text-shadow:0 4px 28px #000}.eyebrow{font-size:1.1vw;letter-spacing:.38em;color:#b7c9d8;margin-bottom:2.4vh}
h1{font-size:clamp(48px,7vw,132px);line-height:.98;letter-spacing:-.045em;margin:0 0 2vh;font-weight:750;max-width:90%}p{font-size:clamp(18px,2vw,34px);line-height:1.4;color:#d1dce5;max-width:72%;margin:0}
.grain{position:absolute;inset:0;opacity:.12;background-image:repeating-radial-gradient(#fff 0 .5px,transparent .5px 3px);background-size:5px 5px;mix-blend-mode:soft-light}
.lyrics{position:absolute;z-index:8;left:8%;right:8%;bottom:7%;display:flex;justify-content:center;gap:.5em;flex-wrap:wrap;font-size:clamp(20px,2.3vw,42px);font-weight:650;text-shadow:0 3px 15px #000}
.lyric{opacity:0;animation:lyric-show var(--span)s linear var(--delay)s forwards}
@keyframes float{to{transform:translate3d(6vw,4vh,0) scale(1.12)}}
@keyframes scene-in{0%{opacity:0}8%{opacity:1}90%{opacity:1}100%{opacity:0}}
@keyframes lyric-show{0%{opacity:0;transform:translateY(12px)}12%{opacity:1;transform:translateY(0)}85%{opacity:1}100%{opacity:0}}
</style></head><body><div id="root" data-composition-id="rainyvid-main"
data-start="0" data-duration="__DURATION__" data-fps="24"
data-width="__WIDTH__" data-height="__HEIGHT__" data-no-timeline>
__SCENES__<div class="lyrics">__LYRICS__</div></div></body></html>"""
    return (
        page.replace("__LANG__", _safe(request.get("language", "mn"), 20))
        .replace("__DURATION__", str(duration))
        .replace("__WIDTH__", str(width))
        .replace("__HEIGHT__", str(height))
        .replace("__SCENES__", "\n".join(scenes))
        .replace("__LYRICS__", "".join(lyric_html))
    )


def render_hyperframes(request: dict[str, Any], output: Path, workdir: Path) -> dict[str, Any]:
    workdir.mkdir(parents=True, exist_ok=True)
    (workdir / "index.html").write_text(build_composition(request), encoding="utf-8")
    output.parent.mkdir(parents=True, exist_ok=True)

    # HyperFrames' --resolution accepts named canvas presets, not "720p".
    # Keep the authored 720p canvas unchanged; supersample 1080p to the
    # matching landscape/portrait/square preset.
    args = [
        "render", str(workdir), "--output", str(output),
        "--fps", "24", "--quality", os.getenv("HYPERFRAMES_QUALITY", "standard"),
    ]
    if request.get("resolution", "720p") == "1080p":
        preset = {"16:9": "landscape", "9:16": "portrait", "1:1": "square"}[
            request.get("aspect_ratio", "16:9")
        ]
        args += ["--resolution", preset]

    command = _command(args)
    env = os.environ.copy()
    env.update({"LIBGL_ALWAYS_SOFTWARE": "1", "ANGLE_DEFAULT_PLATFORM": "swiftshader"})
    result = subprocess.run(
        command, cwd=workdir, env=env, capture_output=True, text=True,
        timeout=max(900, int(request.get("duration_seconds", 15)) * 120),
    )
    if result.returncode != 0 or not output.exists():
        detail = (result.stderr or result.stdout or "HyperFrames exited without producing a video")[-3000:]
        raise RuntimeError("HyperFrames CPU render failed: " + detail)
    return {"output": output, "engine": "HyperFrames HTML/CSS + Chromium software + FFmpeg"}
