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
HF_HUB_CACHE.mkdir(parents=True, exist_ok=True)

# Set cache variables BEFORE importing huggingface_hub, which reads cache
# configuration during import/initialization.
os.environ["HF_HOME"] = str(CACHE)
os.environ["HF_HUB_CACHE"] = str(HF_HUB_CACHE)
os.environ["HF_HUB_OFFLINE"] = "0"
os.environ["TRANSFORMERS_OFFLINE"] = "0"

from huggingface_hub import snapshot_download

REPOS = [
    "Bokhbat/mongolian-vits-tts",
    "btsee/oron-tts",
    "hexgrad/Kokoro-82M",
    "Systran/faster-whisper-small",
    "charactr/vocos-mel-24khz",
]
for repo in REPOS:
    print(f"Downloading {repo} into {HF_HUB_CACHE} ...")
    snapshot_download(repo_id=repo, cache_dir=str(HF_HUB_CACHE))

print("Open model caches staged. Review each upstream model and runtime license before redistribution.")
