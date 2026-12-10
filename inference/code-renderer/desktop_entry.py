"""PyInstaller entry point for the self-contained Windows renderer."""
import os
import uvicorn
from app import app as rainyvid_app

if __name__ == "__main__":
    uvicorn.run(rainyvid_app, host="127.0.0.1", port=int(os.getenv("PORT", "8101")), log_level="warning")
