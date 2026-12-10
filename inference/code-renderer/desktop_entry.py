"""PyInstaller entry point for the self-contained Windows renderer."""
import os
import uvicorn

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=int(os.getenv("PORT", "8101")), log_level="warning")
