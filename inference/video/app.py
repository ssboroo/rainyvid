import os
import uuid
import threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import torch
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from diffusers import AutoencoderKLWan, WanPipeline
from diffusers.schedulers.scheduling_unipc_multistep import UniPCMultistepScheduler
from diffusers.utils import export_to_video

MODEL_ID = os.getenv("MODEL_ID", "Wan-AI/Wan2.1-T2V-1.3B-Diffusers")
OUTPUT_DIR = Path(os.getenv("VIDEO_OUTPUT_DIR", "/data/videos"))
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="RAINYVID Wan Video Worker", version="0.1.0")
executor = ThreadPoolExecutor(max_workers=1)
jobs: dict[str, dict[str, Any]] = {}
jobs_lock = threading.Lock()
pipeline = None

class VideoRequest(BaseModel):
    prompt: str = Field(min_length=8, max_length=8000)
    duration_seconds: int = Field(default=5, ge=1, le=5)
    aspect_ratio: str = Field(default="16:9", pattern="^(16:9|9:16|1:1)$")
    language: str = Field(default="English", max_length=48)
    project_type: str = Field(default="short", max_length=32)

@app.on_event("startup")
def load_model():
    global pipeline
    if not torch.cuda.is_available():
        raise RuntimeError("Wan video inference requires a CUDA GPU on the remote worker.")
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    vae = AutoencoderKLWan.from_pretrained(MODEL_ID, subfolder="vae", torch_dtype=torch.float32)
    pipeline = WanPipeline.from_pretrained(MODEL_ID, vae=vae, torch_dtype=dtype)
    pipeline.scheduler = UniPCMultistepScheduler.from_config(pipeline.scheduler.config, flow_shift=3.0)
    pipeline.enable_model_cpu_offload()
    pipeline.enable_vae_slicing()
    pipeline.enable_vae_tiling()

def render(job_id: str, request: VideoRequest):
    try:
        with jobs_lock:
            jobs[job_id]["status"] = "running"
            jobs[job_id]["progress"] = 5
        width, height = {"16:9": (832, 480), "9:16": (480, 832), "1:1": (640, 640)}[request.aspect_ratio]
        # Wan 2.1 T2V 1.3B is validated here as a short 480p clip model.
        frames = 4 * (request.duration_seconds * 16 // 4) + 1
        frames = min(max(frames, 17), 81)
        with torch.inference_mode():
            result = pipeline(
                prompt=request.prompt,
                negative_prompt="low quality, blurry, flicker, distorted anatomy, text, watermark, static image",
                height=height,
                width=width,
                num_frames=frames,
                guidance_scale=5.0,
            ).frames[0]
        output = OUTPUT_DIR / f"{job_id}.mp4"
        export_to_video(result, str(output), fps=16)
        with jobs_lock:
            jobs[job_id].update(status="completed", progress=100, video_url=f"/v1/videos/{job_id}")
    except Exception as exc:
        with jobs_lock:
            jobs[job_id].update(status="failed", error=str(exc)[:1200], progress=0)

@app.get("/health")
def health():
    return {"ok": True, "service": "wan-video", "model": MODEL_ID, "cuda": torch.cuda.is_available(), "loaded": pipeline is not None}

@app.post("/v1/video/jobs", status_code=202)
def create_job(request: VideoRequest):
    if pipeline is None:
        raise HTTPException(503, "Video model is not loaded")
    job_id = uuid.uuid4().hex
    with jobs_lock:
        jobs[job_id] = {"job_id": job_id, "status": "queued", "progress": 0}
    executor.submit(render, job_id, request)
    return jobs[job_id]

@app.get("/v1/jobs/{job_id}")
def get_job(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job

@app.get("/v1/videos/{job_id}")
def get_video(job_id: str):
    path = OUTPUT_DIR / f"{job_id}.mp4"
    if not path.exists():
        raise HTTPException(404, "Video is not ready")
    return FileResponse(path, media_type="video/mp4", filename=f"rainyvid-{job_id}.mp4")
