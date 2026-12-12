"""PyInstaller entry point for the self-contained Windows speech worker."""
import os
import sys

# Windows may select the active ANSI code page (for example cp1252) for a
# console-less PyInstaller process. Coqui/TTS dependencies can emit Mongolian
# diagnostics while synthesizing; a non-UTF-8 stdout then raises UnicodeEncodeError
# and turns an otherwise valid synthesis request into HTTP 500.
os.environ["PYTHONUTF8"] = "1"
os.environ["PYTHONIOENCODING"] = "utf-8:backslashreplace"
for _stream in (sys.stdout, sys.stderr):
    if _stream is not None and hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="backslashreplace")
        except (OSError, ValueError):
            pass

import uvicorn
from app import app as rainyvid_speech_app

if __name__ == "__main__":
    uvicorn.run(rainyvid_speech_app, host="127.0.0.1", port=int(os.getenv("PORT", "8102")), log_level="warning")
