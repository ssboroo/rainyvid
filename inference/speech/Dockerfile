FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 HF_HOME=/models/huggingface TTS_HOME=/models/tts
RUN apt-get update && apt-get install -y --no-install-recommends git espeak-ng libsndfile1 ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
COPY *.py .
RUN mkdir -p /data/audio /data/voices /models/tts
ENV AUDIO_OUTPUT_DIR=/data/audio
EXPOSE 8102
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8102"]
