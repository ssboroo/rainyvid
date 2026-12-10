"""Download public speech model weights on a connected release-build machine.

The Hugging Face cache path deliberately matches the runtime's HF_HOME layout:
HF_HOME/models/huggingface and HF_HUB_CACHE/models/huggingface/hub.
No end-user PC invokes this script. Review model licenses before bundling.
"""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL_ROOT = ROOT / "offline-assets" / "models"
CACHE = MODEL_ROOT / "huggingface"
HF_HUB_CACHE = CACHE / "hub"
TTS_CACHE = MODEL_ROOT / "tts"
HF_HUB_CACHE.mkdir(parents=True, exist_ok=True)
TTS_CACHE.mkdir(parents=True, exist_ok=True)

# Set all cache variables BEFORE importing huggingface_hub or TTS. Both
# libraries read cache configuration during import/initialization.
os.environ["HF_HOME"] = str(CACHE)
os.environ["HF_HUB_CACHE"] = str(HF_HUB_CACHE)
os.environ["TTS_HOME"] = str(TTS_CACHE)
os.environ["HF_HUB_OFFLINE"] = "0"
os.environ["TRANSFORMERS_OFFLINE"] = "0"

from huggingface_hub import snapshot_download

REPOS = [
    "Bokhbat/mongolian-vits-tts",
    "btsee/oron-tts",
    "hexgrad/Kokoro-82M",
    "Systran/faster-whisper-small",
]
for repo in REPOS:
    print(f"Downloading {repo} into {HF_HUB_CACHE} ...")
    snapshot_download(repo_id=repo, cache_dir=str(HF_HUB_CACHE))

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
