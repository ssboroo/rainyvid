FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 HF_HOME=/models/huggingface HF_HUB_CACHE=/models/huggingface/hub HF_HUB_OFFLINE=1
RUN apt-get update && apt-get install -y --no-install-recommends git ffmpeg libsndfile1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir -r requirements.txt
COPY app.py desktop_entry.py ./
RUN mkdir -p /models/huggingface/hub
EXPOSE 8103
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8103"]
