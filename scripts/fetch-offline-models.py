"""Download public speech model weights on a connected release-build machine.

No end-user PC invokes this script. Review model licenses before bundling.
"""
import os
from pathlib import Path
from huggingface_hub import snapshot_download

ROOT = Path(__file__).resolve().parents[1]
MODEL_ROOT = ROOT / "offline-assets" / "models"
CACHE = MODEL_ROOT / "huggingface"
TTS_CACHE = MODEL_ROOT / "tts"
CACHE.mkdir(parents=True, exist_ok=True)
TTS_CACHE.mkdir(parents=True, exist_ok=True)
os.environ["HF_HOME"] = str(CACHE)
os.environ["TTS_HOME"] = str(TTS_CACHE)

REPOS = [
    "Bokhbat/mongolian-vits-tts",
    "btsee/oron-tts",
    "hexgrad/Kokoro-82M",
    "Systran/faster-whisper-small",
]
for repo in REPOS:
    print(f"Downloading {repo} into the offline release cache...")
    snapshot_download(repo_id=repo, cache_dir=str(CACHE), resume_download=True)

# XTTS-v2 has a separate Coqui Public Model License. This is a build-time
# download only; include its license/attribution in MODEL-LICENSES before shipping.
try:
    from TTS.api import TTS
    print("Caching XTTS-v2 weights for offline multilingual voice cloning...")
    TTS("tts_models/multilingual/multi-dataset/xtts_v2", gpu=False)
except Exception as exc:
    raise SystemExit(
        "Could not cache XTTS-v2. Do not ship an installer that advertises "
        f"multilingual XTTS cloning without its local weights: {exc}"
    )

print("All speech model caches staged. Review each upstream license before redistribution.")
