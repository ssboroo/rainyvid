FROM python:3.10-slim
ENV PYTHONUNBUFFERED=1 HF_HOME=/models/huggingface
RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng libsndfile1 ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir -r requirements.txt
COPY app.py .
RUN mkdir -p /data/audio
ENV AUDIO_OUTPUT_DIR=/data/audio
EXPOSE 8102
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8102"]
