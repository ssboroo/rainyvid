FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 VIDEO_OUTPUT_DIR=/data/videos
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
RUN mkdir -p /data/videos
EXPOSE 8101
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8101"]
