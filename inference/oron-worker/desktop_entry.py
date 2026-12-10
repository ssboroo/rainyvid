"""PyInstaller entry point for the isolated OronTTS worker."""
import os
import uvicorn

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=int(os.getenv("PORT", "8103")), log_level="warning")
