# RAINYVID Code Cinema Engine

A deterministic procedural motion-video renderer. It uses Python, Pillow, NumPy and FFmpeg on CPU. It downloads no AI model weights and does not require a GPU.

## What it creates

- Animated cinematic atmospheric backgrounds, procedural skyline/parallax, particles, light rays, vignette and letterboxed scenes.
- Scene titles and visual-direction captions from the RAINYVID storyboard.
- H.264 MP4 output in 16:9, 9:16 or 1:1.
- Asynchronous jobs with progress and result URLs.

## Run

```bash
docker build -t rainyvid-code-renderer .
docker run --rm -p 8101:8101 -v rainyvid-videos:/data/videos rainyvid-code-renderer
```

Health: `GET /health`

Create a job: `POST /v1/video/jobs`

```json
{
  "prompt": "A lonely traveler searches for home in a distant future",
  "duration_seconds": 15,
  "aspect_ratio": "16:9",
  "language": "Mongolian",
  "project_type": "story",
  "title": "The Last Journey",
  "beats": [
    {"beat":"The Empty City","purpose":"A traveler enters a silent city","visualDirection":"Wide atmospheric shot, distant skyline, drifting dust","durationSeconds":8},
    {"beat":"A Light Remains","purpose":"A single light guides the traveler","visualDirection":"Slow push-in, warm window against cold blue night","durationSeconds":7}
  ]
}
```

Poll: `GET /v1/jobs/{job_id}`

Download: `GET /v1/videos/{job_id}`

## Quality and limitations

This is code-generated motion graphics, not generative video AI. It does not synthesize realistic actors, natural landscapes or physically complex actions from text. It is a starter cinematic graphics engine; richer authored scene templates, 3D scenes, character rigs, compositing, soundtrack and voice-over can be added incrementally. Rendering is CPU-bound; 1080p/long timelines take time and need disk space. Keep concurrent render workers low on small machines.
