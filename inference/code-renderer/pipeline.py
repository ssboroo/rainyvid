"""Reelwright/Videos-ai-inspired observable local production pipeline contract."""
from __future__ import annotations
from dataclasses import dataclass
from typing import Any, Callable

@dataclass(frozen=True)
class Stage:
    name: str
    description: str
    required: bool = True

PRODUCTION_STAGES = (
    Stage("storyboard", "Convert the brief into ordered scenes and durations"),
    Stage("voice", "Generate narration/dialogue through the Mongolian speech worker"),
    Stage("music", "Attach licensed soundtrack and effects", False),
    Stage("lyrics", "Align supplied lyrics with ASR timestamps and fuzzy matching", False),
    Stage("timeline", "Place voice, music, ambience and SFX on editable tracks"),
    Stage("render", "Render through HyperFrames or Blender Cycles CPU"),
    Stage("master", "Mux, normalize and export MP4 with FFmpeg"),
)

def describe_pipeline() -> list[dict[str, Any]]:
    return [{"name": s.name, "description": s.description, "required": s.required} for s in PRODUCTION_STAGES]

def run_pipeline(context: dict[str, Any], handlers: dict[str, Callable[[dict[str, Any]], dict[str, Any]]]) -> dict[str, Any]:
    results = context.setdefault("stages", {})
    for stage in PRODUCTION_STAGES:
        handler = handlers.get(stage.name)
        if handler is None:
            if stage.required:
                raise RuntimeError(f"Required pipeline stage is not configured: {stage.name}")
            continue
        results[stage.name] = handler(context)
        context.update(results[stage.name])
    return context
