"""OpenChatCut-inspired native timeline model and FFmpeg audio mixer; no AGPL source copied."""
from __future__ import annotations
import subprocess
from pathlib import Path
from typing import Literal
from pydantic import BaseModel, Field, model_validator

class TimelineClip(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    asset: str = Field(min_length=1, max_length=1024)
    start: float = Field(ge=0, le=3600)
    duration: float = Field(gt=0, le=3600)
    source_in: float = Field(default=0, ge=0)
    volume: float = Field(default=1.0, ge=0, le=4)
    fade_in: float = Field(default=0, ge=0, le=30)
    fade_out: float = Field(default=0, ge=0, le=30)

class TimelineTrack(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    kind: Literal["voice", "music", "sfx", "ambience"]
    muted: bool = False
    clips: list[TimelineClip] = Field(default_factory=list, max_length=100)

class TimelineProject(BaseModel):
    duration: float = Field(gt=0, le=3600)
    tracks: list[TimelineTrack] = Field(default_factory=list, max_length=32)
    @model_validator(mode="after")
    def clips_fit_project(self):
        for track in self.tracks:
            for clip in track.clips:
                if clip.start + clip.duration > self.duration + 0.001:
                    raise ValueError(f"Clip {clip.id} exceeds project duration")
        return self

def mix_audio_tracks(project: TimelineProject, output: Path) -> Path:
    active = [(track, clip) for track in project.tracks if not track.muted for clip in track.clips]
    if not active:
        raise ValueError("Timeline has no unmuted audio clips")
    command = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    for _, clip in active:
        source = Path(clip.asset).expanduser().resolve()
        if not source.is_file():
            raise FileNotFoundError(f"Audio asset not found: {source.name}")
        command += ["-i", str(source)]
    filters, labels = [], []
    for index, (_, clip) in enumerate(active):
        label = f"a{index}"
        fade_filters = ""
        if clip.fade_in:
            fade_filters += f",afade=t=in:st=0:d={min(clip.fade_in, clip.duration)}"
        if clip.fade_out:
            fade_filters += f",afade=t=out:st={max(0, clip.duration-clip.fade_out)}:d={min(clip.fade_out, clip.duration)}"
        filters.append(f"[{index}:a]atrim=start={clip.source_in}:duration={clip.duration},asetpts=PTS-STARTPTS,volume={clip.volume}{fade_filters},adelay={int(clip.start*1000)}|{int(clip.start*1000)}[{label}]")
        labels.append(f"[{label}]")
    filters.append("".join(labels) + f"amix=inputs={len(labels)}:duration=longest:normalize=0,apad,atrim=duration={project.duration},alimiter=limit=0.95[out]")
    output.parent.mkdir(parents=True, exist_ok=True)
    command += ["-filter_complex", ";".join(filters), "-map", "[out]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", str(output)]
    subprocess.run(command, check=True, timeout=max(300, int(project.duration*30)))
    return output
