"""PyInstaller entry point for the self-contained Windows speech worker."""
import os
import uvicorn
from app import app as rainyvid_speech_app

if __name__ == "__main__":
    uvicorn.run(rainyvid_speech_app, host="127.0.0.1", port=int(os.getenv("PORT", "8102")), log_level="warning")
