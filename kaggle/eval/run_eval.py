"""Kaggle entry point (private, GPU T4 x2). Reads jobs.json from the bundle dataset and runs
scripts/05_evaluate.py (or 06_train_lora.py) for each job. Outputs land in /kaggle/working.

jobs.json example:
  [{"kind": "eval", "arm": "A", "splits": ["dev"]},
   {"kind": "train", "arm": "Bk", "train": "data/refined/arm_b_train.jsonl"},
   {"kind": "eval", "arm": "Bk", "adapter": "/kaggle/working/adapters/Bk", "splits": ["dev", "test_id", "test_ood"]}]
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

BUNDLE = next(Path("/kaggle/input").rglob("jobs_a.json")).parent  # bundle root, wherever Kaggle mounts it
WORK = Path("/kaggle/working")
REPO = WORK / "repo"
MODEL = "Qwen/Qwen3.5-2B"

if not REPO.exists():
    shutil.copytree(BUNDLE, REPO)
    for z in list(REPO.rglob("*.zip")):  # directories uploaded with --dir-mode zip
        shutil.unpack_archive(z, z.with_suffix(""))
        z.unlink()
print(sorted(str(p.relative_to(REPO)) for p in REPO.rglob("*") if p.is_file())[:40], flush=True)
env = dict(os.environ, PYTHONPATH=str(REPO / "src"))


def sh(cmd):
    print("$", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=REPO, env=env)


sh([sys.executable, "-m", "pip", "install", "-q", "-U", "transformers>=5.27", "peft>=0.22", "accelerate"])
# Fast kernels for Qwen3.5's linear-attention layers; evaluation still works (slower) if these fail.
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "flash-linear-attention", "causal-conv1d"], cwd=REPO)
sh(["nvidia-smi"])

JOBS_FILE = "jobs_a.json"
for job in json.loads((REPO / JOBS_FILE).read_text()):
    if job["kind"] == "train":
        sh([sys.executable, "scripts/06_train_lora.py", "--model", MODEL, "--train", job["train"],
            "--out", str(WORK / "adapters" / job["arm"])])
    else:
        cmd = [sys.executable, "scripts/05_evaluate.py", "--arm", job["arm"], "--model", MODEL,
               "--splits", *job["splits"], "--data", "data/frozen", "--out", str(WORK / "results"),
               "--dtype", job.get("dtype", "float16"), "--batch-size", str(job.get("batch_size", 16))]
        if job.get("adapter"):
            cmd += ["--adapter", job["adapter"]]
        if job.get("limit"):
            cmd += ["--limit", str(job["limit"])]
        sh(cmd)
