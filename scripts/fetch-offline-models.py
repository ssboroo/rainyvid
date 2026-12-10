"""Stage the exact local model files needed by RAINYVID on a connected build PC."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL_ROOT = ROOT / "offline-assets" / "models"
CACHE = MODEL_ROOT / "huggingface"
HF_HUB_CACHE = CACHE / "hub"
LICENSE_DIR = MODEL_ROOT / "MODEL-LICENSES"
HF_HUB_CACHE.mkdir(parents=True, exist_ok=True)
LICENSE_DIR.mkdir(parents=True, exist_ok=True)

# Configure before importing huggingface_hub/transformers.
os.environ["HF_HOME"] = str(CACHE)
os.environ["HF_HUB_CACHE"] = str(HF_HUB_CACHE)
os.environ["HF_HUB_OFFLINE"] = "0"
os.environ["TRANSFORMERS_OFFLINE"] = "0"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

from huggingface_hub import snapshot_download

MODELS = {
    "Bokhbat/mongolian-vits-tts": ["best_model.pth", "config.json", "speakers.pth"],
    "hexgrad/Kokoro-82M": ["config.json", "kokoro-v1_0.pth", "voices/af_heart.pt"],
    "Systran/faster-whisper-small": ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
}

versions = []
for repo, required_files in MODELS.items():
    print(f"Downloading {repo} ...", flush=True)
    snapshot = Path(snapshot_download(repo_id=repo, cache_dir=str(HF_HUB_CACHE)))
    missing = [name for name in required_files if not (snapshot / name).is_file()]
    if missing:
        raise SystemExit(f"{repo} snapshot {snapshot.name} is missing required files: {missing}")
    versions.append(f"{repo}\t{snapshot.name}\t" + ", ".join(required_files))
    print(f"Verified {repo} at revision {snapshot.name}", flush=True)

(LICENSE_DIR / "MODEL-VERSIONS.txt").write_text("\n".join(versions) + "\n", encoding="utf-8")
print("All RAINYVID model snapshots downloaded and validated. See MODEL-LICENSES/MODEL-VERSIONS.txt.")
