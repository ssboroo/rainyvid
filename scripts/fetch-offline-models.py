"""Download public model snapshots during the release build, never on end-user PCs.

Run once on a connected build machine. The resulting cache is copied into the installer.
"""
from pathlib import Path
from huggingface_hub import snapshot_download

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "offline-assets" / "models" / "huggingface"
REPOS = [
    "Bokhbat/mongolian-vits-tts",
    "btsee/oron-tts",
    "hexgrad/Kokoro-82M",
    "Systran/faster-whisper-small",
]
CACHE.mkdir(parents=True, exist_ok=True)
for repo in REPOS:
    print(f"Downloading {repo} into the offline release cache...")
    snapshot_download(repo_id=repo, cache_dir=str(CACHE), resume_download=True)
print("Model snapshots cached. Review each upstream license before redistribution.")
