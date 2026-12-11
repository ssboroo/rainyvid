"""RAINYVID procedural code-video renderer. CPU-only; no model weights or GPU."""
import json
import math
import os
import shutil
import random
import subprocess
import tempfile
import threading
import uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Literal

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from hyperframes import render_hyperframes
from pipeline import describe_pipeline
from engine_policy import select_engine
from timeline import TimelineProject, mix_audio_tracks

OUT = Path(os.getenv("VIDEO_OUTPUT_DIR", "/data/videos"))
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1280, 720
FPS = 24
app = FastAPI(title="RAINYVID Procedural Cinema Engine", version="1.0.0")
pool = ThreadPoolExecutor(max_workers=max(1, int(os.getenv("RENDER_WORKERS", "1"))))
jobs: dict[str, dict[str, Any]] = {}
lock = threading.Lock()

class Beat(BaseModel):
    beat: str = Field(default="Scene", max_length=160)
    purpose: str = Field(default="", max_length=500)
    visualDirection: str = Field(default="", max_length=1000)
    durationSeconds: int = Field(default=5, ge=1, le=20)

class SceneDescription(BaseModel):
    environment: Literal["auto", "mountains", "forest", "desert", "ocean", "city", "space"] = "auto"
    camera_motion: Literal["dolly", "orbit", "pan", "crane", "static"] = "dolly"
    time_of_day: Literal["dawn", "day", "sunset", "night"] = "sunset"
    atmosphere: Literal["clear", "mist", "fog", "storm", "dust"] = "clear"
    seed: int = Field(default=42, ge=0, le=2147483647)

class LyricCue(BaseModel):
    text: str = Field(min_length=1, max_length=240)
    start: float = Field(ge=0, le=7200)
    end: float = Field(gt=0, le=7200)

class RenderRequest(BaseModel):
    prompt: str = Field(min_length=8, max_length=8000)
    duration_seconds: int = Field(default=15, ge=3, le=120)
    aspect_ratio: str = Field(default="16:9", pattern="^(16:9|9:16|1:1)$")
    language: str = Field(default="Mongolian", max_length=48)
    project_type: str = Field(default="story", max_length=32)
    title: str = Field(default="RAINYVID", max_length=120)
    beats: list[Beat] = Field(default_factory=list, max_length=24)
    lyrics: list[LyricCue] = Field(default_factory=list, max_length=500)
    style: str = Field(default="cinematic", max_length=32)
    resolution: str = Field(default="720p", pattern="^(720p|1080p)$")
    compute_profile: Literal["auto", "eco", "balanced", "quality"] = "auto"
    scene: SceneDescription = Field(default_factory=SceneDescription)

def font(size: int, bold: bool = False):
    candidates = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()

def make_backdrop(t: float, seed: int, width: int, height: int):
    rng = random.Random(seed)
    yy, xx = np.mgrid[0:height, 0:width]
    # Slow-moving atmospheric color fields, generated deterministically on CPU.
    x = xx / max(width - 1, 1)
    y = yy / max(height - 1, 1)
    phase = t * 0.12
    glow1 = np.exp(-(((x - (0.22 + 0.12 * math.sin(phase))) ** 2) / 0.12 + ((y - 0.35) ** 2) / 0.30))
    glow2 = np.exp(-(((x - (0.78 + 0.08 * math.cos(phase * .7))) ** 2) / 0.10 + ((y - 0.72) ** 2) / 0.20))
    horizon = np.clip(1.0 - np.abs(y - (0.70 + 0.025 * math.sin(phase * 2))) * 3.0, 0, 1)
    arr = np.zeros((height, width, 3), dtype=np.float32)
    arr[:] = [5, 9, 17]
    arr += glow1[..., None] * np.array([25, 47, 70], dtype=np.float32)
    arr += glow2[..., None] * np.array([75, 35, 25], dtype=np.float32)
    arr += horizon[..., None] * np.array([10, 13, 18], dtype=np.float32)
    noise = np.random.default_rng(seed + int(t * FPS)).normal(0, 1.0, (height, width, 1))
    arr += noise
    return Image.fromarray(np.uint8(np.clip(arr, 0, 255))).convert("RGB")

def draw_frame(request: RenderRequest, frame: int, width: int, height: int, seed: int):
    t = frame / FPS
    duration = request.duration_seconds
    scene_count = max(1, len(request.beats))
    scene_index = min(scene_count - 1, int(t / duration * scene_count))
    beat = request.beats[scene_index] if request.beats else Beat(beat=request.title, purpose=request.prompt, visualDirection=request.prompt)
    local_t = (t / duration * scene_count) % 1.0
    image = make_backdrop(t, seed + scene_index * 7919, width, height)
    # Cinematic parallax: a soft, drifting skyline built from procedural geometry.
    draw = ImageDraw.Draw(image, "RGBA")
    horizon = int(height * (.70 + .012 * math.sin(t * .5)))
    rng = random.Random(seed + scene_index)
    x = -int((t * 12) % 90)
    while x < width:
        bw = rng.randint(max(18, width // 45), max(30, width // 18))
        bh = rng.randint(int(height * .05), int(height * .27))
        top = horizon - bh
        draw.rectangle((x, top, x + bw, height), fill=(3, 7, 13, 190))
        # Tiny warm windows add depth without pretending to be generated footage.
        for wy in range(top + 12, horizon - 8, 19):
            for wx in range(x + 7, x + bw - 4, 14):
                if rng.random() > .72:
                    draw.rectangle((wx, wy, wx + 3, wy + 5), fill=(220, 166, 104, 100))
        x += bw + rng.randint(3, 12)
    # Volumetric light rays and drifting particles.
    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay, "RGBA")
    for i in range(7):
        px = int((i / 7 * width + math.sin(t * .25 + i) * width * .07) % width)
        od.polygon([(px, 0), (px + width // 14, 0), (px + width // 5, horizon), (px - width // 20, horizon)], fill=(93, 151, 186, 10))
    for i in range(100):
        px = int((rng.random() * width + math.sin(t * .35 + i) * 16) % width)
        py = int((rng.random() * height + t * (5 + i % 9)) % height)
        radius = 1 if i % 5 else 2
        od.ellipse((px-radius, py-radius, px+radius, py+radius), fill=(190, 218, 230, rng.randint(18, 75)))
    overlay = overlay.filter(ImageFilter.GaussianBlur(2))
    image = Image.alpha_composite(image.convert("RGBA"), overlay)
    draw = ImageDraw.Draw(image, "RGBA")
    # Scene title and synopsis, with restrained film-title typography.
    title = (beat.beat or request.title).strip()[:90]
    subtitle = (beat.visualDirection or beat.purpose or request.prompt).strip().replace("\n", " ")
    subtitle = subtitle[:170]
    fade_in = min(1.0, local_t / .12)
    fade_out = min(1.0, (1.0 - local_t) / .15)
    alpha = int(235 * max(0.0, min(fade_in, fade_out)))
    title_font = font(max(24, int(height * .055)), True)
    sub_font = font(max(14, int(height * .022)))
    margin = int(width * .075)
    y = int(height * .72)
    draw.rectangle((0, y - int(height*.09), width, height), fill=(0, 0, 0, 72))
    draw.text((margin, y), title, font=title_font, fill=(246, 246, 241, alpha), stroke_width=1, stroke_fill=(0,0,0,120))
    draw.text((margin, y + int(height*.075)), subtitle, font=sub_font, fill=(210, 218, 224, int(alpha*.82)))
    # Letterbox bars for a filmic frame.
    bar = max(0, int(height * .035))
    draw.rectangle((0, 0, width, bar), fill=(0, 0, 0, 255))
    draw.rectangle((0, height-bar, width, height), fill=(0, 0, 0, 255))
    # Gentle vignette.
    vignette = Image.new("L", (width, height), 0)
    vd = ImageDraw.Draw(vignette)
    vd.ellipse((-width*.18, -height*.25, width*1.18, height*1.25), fill=210)
    vignette = vignette.filter(ImageFilter.GaussianBlur(max(8, width//18)))
    dark = Image.new("RGBA", (width, height), (0,0,0,75))
    dark.putalpha(Image.eval(vignette, lambda p: 75 - int(p * 75 / 255)))
    image = Image.alpha_composite(image, dark)
    return image.convert("RGB")

def detect_environment(req: RenderRequest) -> str:
    text = " ".join([req.prompt] + [b.visualDirection + " " + b.purpose + " " + b.beat for b in req.beats]).lower()
    keywords = {
        "mountains": ["mountain", "mountains", "уул", "уулс", "оргил", "хад"],
        "forest": ["forest", "woods", "ой", "ойн", "мод", "тайга"],
        "desert": ["desert", "dune", "sand", "цөл", "элс", "манхан"],
        "ocean": ["ocean", "sea", "waves", "далай", "тэнгис", "давлагаа"],
        "city": ["city", "urban", "street", "хот", "гудамж", "барилга"],
        "space": ["space", "galaxy", "planet", "cosmos", "сансар", "гараг", "одод"]
    }
    for environment, terms in keywords.items():
        if any(term in text for term in terms):
            return environment
    return "city"

def render_blender(job_id: str, req: RenderRequest, temp: Path, width: int, height: int, policy: dict[str, Any]):
    blender_bin = os.getenv("BLENDER_BIN", "blender")
    executable = blender_bin if Path(blender_bin).is_file() else shutil.which(blender_bin)
    if not executable:
        raise RuntimeError("Blender CPU backend selected but Blender executable was not found. Set BLENDER_BIN.")
    scene_data = req.scene.model_dump()
    if scene_data["environment"] == "auto":
        scene_data["environment"] = detect_environment(req)
    payload = req.model_dump()
    payload["scene"] = scene_data
    payload["width"], payload["height"] = width, height
    payload["compute_profile"] = policy["profile"]
    payload["render_samples"] = int(os.getenv("BLENDER_SAMPLES", str(policy["render_settings"]["samples"])))
    request_file = temp / "scene.json"
    request_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    script = Path(__file__).with_name("blender_scene.py")
    frames = req.duration_seconds * FPS
    threads = max(1, min(policy["workers"], int(os.getenv("RENDER_THREADS", str(policy["workers"])))))
    with lock:
        jobs[job_id].update(status="rendering", progress=3, engine="Blender Cycles CPU", environment=scene_data["environment"])
    command = [
        str(executable), "--background", "--factory-startup", "--threads", str(threads),
        "--python-exit-code", "1", "--python", str(script), "--",
        "--request", str(request_file), "--output", str(temp),
        "--frames", str(frames), "--fps", str(FPS), "--threads", str(threads)
    ]
    result = subprocess.run(command, check=False, capture_output=True, text=True,
                            timeout=max(900, req.duration_seconds * 120))
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "Blender exited with an unknown error")[-3000:]
        raise RuntimeError("Blender CPU render failed: " + detail)
    with lock:
        jobs[job_id]["progress"] = 88
    output = OUT / f"{job_id}.mp4"
    subprocess.run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-framerate", str(FPS), "-start_number", "1",
        "-i", str(temp / "frame_%04d.png"),
        "-c:v", "libx264", "-preset", policy["render_settings"]["ffmpeg_preset"], "-crf", str(policy["render_settings"]["crf"]),
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)
    ], check=True, timeout=max(180, req.duration_seconds * 45))
    return output, scene_data["environment"]

def render(job_id: str, req: RenderRequest):
    temp = OUT / f"{job_id}_frames"
    temp.mkdir(exist_ok=True)
    try:
        sizes = {"720p": {"16:9": (1280,720), "9:16": (720,1280), "1:1": (960,960)}, "1080p": {"16:9": (1920,1080), "9:16": (1080,1920), "1:1": (1440,1440)}}
        width, height = sizes[req.resolution][req.aspect_ratio]
        total = req.duration_seconds * FPS
        policy = select_engine(req.model_dump(), os.getenv("VIDEO_RENDER_BACKEND", "auto").lower())
        backend = policy["backend"]
        with lock:
            jobs[job_id].update(engine=backend, profile=policy["profile"], workers=policy["workers"], render_settings=policy["render_settings"], engine_reason=policy["reason"], available_ram_bytes=policy["available_ram_bytes"])
        if backend == "hyperframes":
            output = OUT / f"{job_id}.mp4"
            result = render_hyperframes(req.model_dump(), output, temp)
            with lock:
                jobs[job_id].update(status="completed", progress=100, video_url=f"/v1/videos/{job_id}", width=width, height=height, duration_seconds=req.duration_seconds, engine=result["engine"])
            return
        if backend == "blender":
            output, environment = render_blender(job_id, req, temp, width, height, policy)
            with lock:
                jobs[job_id].update(status="completed", progress=100, video_url=f"/v1/videos/{job_id}", width=width, height=height, duration_seconds=req.duration_seconds, engine="Blender Cycles CPU", environment=environment)
            return
        for frame in range(total):
            img = draw_frame(req, frame, width, height, int(job_id[:8], 16))
            img.save(temp / f"{frame:06d}.jpg", quality=policy["render_settings"]["jpeg_quality"], optimize=False)
            if frame % FPS == 0:
                with lock:
                    jobs[job_id]["progress"] = min(90, int(frame / total * 90))
        output = OUT / f"{job_id}.mp4"
        subprocess.run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-framerate", str(FPS), "-i", str(temp / "%06d.jpg"),
            "-c:v", "libx264", "-preset", policy["render_settings"]["ffmpeg_preset"], "-crf", str(policy["render_settings"]["crf"]),
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)
        ], check=True, timeout=max(180, req.duration_seconds * 45))
        with lock:
            jobs[job_id].update(status="completed", progress=100, video_url=f"/v1/videos/{job_id}", width=width, height=height, duration_seconds=req.duration_seconds)
    except Exception as exc:
        with lock:
            jobs[job_id].update(status="failed", error=str(exc)[:1200], progress=0)
    finally:
        for item in temp.glob("*"):
            item.unlink(missing_ok=True)
        temp.rmdir()

@app.get("/health")
def health():
    policy = select_engine({}, os.getenv("VIDEO_RENDER_BACKEND", "auto").lower())
    backend = policy["backend"]
    blender_bin = os.getenv("BLENDER_BIN", "blender")
    blender_path = blender_bin if Path(blender_bin).is_file() else shutil.which(blender_bin)
    hyperframes_bin = os.getenv("HYPERFRAMES_BIN") or shutil.which("hyperframes")
    engines = {"hyperframes": "HyperFrames HTML/CSS + Chromium software + FFmpeg",
               "blender": "Blender Cycles CPU + FFmpeg", "pillow": "Pillow + NumPy + FFmpeg"}
    return {"ok": True, "service": "rainyvid-code-renderer", "gpu_required": False,
            "backend": backend, "profile": policy["profile"], "workers": policy["workers"], "engine_reason": policy["reason"], "available_ram_bytes": policy["available_ram_bytes"], "blender_available": bool(blender_path),
            "hyperframes_available": bool(hyperframes_bin),
            "engine": engines.get(backend, "Unknown renderer backend"),
            "fps": FPS, "resolutions": ["720p", "1080p"],
            "environments": ["mountains", "forest", "desert", "ocean", "city", "space"],
            "integrations": ["hyperframes", "phrasync-compatible-lyrics", "reelwright-style-pipeline", "openchatcut-inspired-timeline", "ffmpeg"]}

@app.post("/v1/video/jobs", status_code=202)
def create_job(req: RenderRequest):
    job_id = uuid.uuid4().hex
    with lock:
        jobs[job_id] = {"job_id": job_id, "status": "queued", "progress": 0}
    pool.submit(render, job_id, req)
    return {"job_id": job_id, "status": "queued", "progress": 0}

@app.get("/v1/jobs/{job_id}")
def get_job(job_id: str):
    with lock:
        result = jobs.get(job_id)
    if result is None:
        raise HTTPException(404, "Job not found")
    return result

@app.get("/v1/videos/{job_id}")
def get_video(job_id: str):
    path = OUT / f"{job_id}.mp4"
    if not path.exists():
        raise HTTPException(404, "Video not ready")
    return FileResponse(path, media_type="video/mp4", filename=f"rainyvid-{job_id}.mp4")


@app.get("/v1/pipeline")
def pipeline_info():
    return {"stages": describe_pipeline(), "available_engines": ["hyperframes", "blender", "pillow"], "resource_policy": select_engine({}, os.getenv("VIDEO_RENDER_BACKEND", "auto").lower()), "gpu_required": False}

@app.post("/v1/timeline/validate")
def validate_timeline(project: TimelineProject):
    clips = [(track.kind, clip.id) for track in project.tracks for clip in track.clips]
    return {"ok": True, "duration": project.duration, "track_count": len(project.tracks),
            "clip_count": len(clips), "tracks": [{"id": t.id, "kind": t.kind, "muted": t.muted, "clips": len(t.clips)} for t in project.tracks]}

@app.post("/v1/timeline/mix")
async def mix_timeline(project_json: str = Form(...), assets: list[UploadFile] = File(...)):
    if len(project_json) > 1_000_000 or len(assets) > 64:
        raise HTTPException(413, "Timeline payload or asset count exceeds the limit")
    try:
        project = TimelineProject.model_validate_json(project_json)
    except Exception as exc:
        raise HTTPException(400, f"Invalid timeline project: {str(exc)[:500]}")
    output = OUT / f"{uuid.uuid4().hex}_timeline_mix.m4a"
    with tempfile.TemporaryDirectory(prefix="timeline_", dir=OUT) as temp_dir:
        temp = Path(temp_dir)
        uploaded = {}
        for item in assets:
            filename = Path(item.filename or "").name
            if not filename or filename in uploaded:
                raise HTTPException(400, "Audio asset filenames must be unique and non-empty")
            target = temp / filename
            data = await item.read()
            if len(data) > 100 * 1024 * 1024:
                raise HTTPException(413, f"Audio asset too large: {filename}")
            target.write_bytes(data)
            uploaded[filename] = target
        for track in project.tracks:
            for clip in track.clips:
                filename = Path(clip.asset).name
                if filename not in uploaded or clip.asset != filename:
                    raise HTTPException(400, f"Timeline asset was not uploaded: {filename}")
                clip.asset = str(uploaded[filename])
        try:
            mix_audio_tracks(project, output)
        except Exception as exc:
            raise HTTPException(422, f"Audio timeline mix failed: {str(exc)[:700]}")
    return FileResponse(output, media_type="audio/mp4", filename="rainyvid-timeline-mix.m4a")

@app.post("/v1/videos/{job_id}/master")
async def master_video(job_id: str, audio: UploadFile = File(...)):
    if not job_id.isalnum() or len(job_id) != 32:
        raise HTTPException(400, "Invalid render job id")
    source = OUT / f"{job_id}.mp4"
    if not source.is_file():
        raise HTTPException(404, "Rendered video not found")
    data = await audio.read()
    if not data or len(data) > 200 * 1024 * 1024:
        raise HTTPException(413, "Audio file is empty or exceeds 200 MB")
    with tempfile.NamedTemporaryFile(prefix="master_audio_", suffix=".audio", dir=OUT, delete=False) as handle:
        handle.write(data)
        audio_path = Path(handle.name)
    output = OUT / f"{job_id}_master.mp4"
    try:
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                        "-i", str(source), "-i", str(audio_path),
                        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                        "-c:a", "aac", "-b:a", "192k", "-af", "apad",
                        "-shortest", "-movflags", "+faststart", str(output)],
                       check=True, timeout=900)
    except Exception as exc:
        raise HTTPException(422, f"Final audio/video master failed: {str(exc)[:700]}")
    finally:
        audio_path.unlink(missing_ok=True)
    return FileResponse(output, media_type="video/mp4", filename=f"rainyvid-{job_id}-master.mp4")
