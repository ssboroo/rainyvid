FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04
ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 HF_HOME=/models/huggingface
RUN apt-get update && apt-get install -y --no-install-recommends python3.10 python3-pip ffmpeg git && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN python3 -m pip install --no-cache-dir --upgrade pip && python3 -m pip install --no-cache-dir -r requirements.txt
COPY app.py .
RUN mkdir -p /data/videos
ENV VIDEO_OUTPUT_DIR=/data/videos MODEL_ID=Wan-AI/Wan2.1-T2V-1.3B-Diffusers
EXPOSE 8101
CMD ["python3","-m","uvicorn","app:app","--host","0.0.0.0","--port","8101"]
