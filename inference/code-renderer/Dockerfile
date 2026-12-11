FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 VIDEO_OUTPUT_DIR=/data/videos BLENDER_BIN=/usr/bin/blender VIDEO_RENDER_BACKEND=blender RENDER_THREADS=4 BLENDER_SAMPLES=16
RUN apt-get update && apt-get install -y --no-install-recommends blender ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
COPY blender_scene.py .
COPY hyperframes.py .
COPY timeline.py .
COPY pipeline.py .
COPY engine_policy.py .
COPY tests ./tests
RUN mkdir -p /data/videos
EXPOSE 8101
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8101"]
