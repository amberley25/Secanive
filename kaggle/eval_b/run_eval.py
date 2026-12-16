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
# Qwen3.5-2B pinned to HF revision 15852e8c. Reading the safetensors lazily from the /kaggle/input mount
# took 26 min per load, so copy the weights to local disk once: from Hugging Face if internet is on,
# else from the private mirror dataset (same revision).
REVISION = "15852e8c16360a2fea060d615a32b45270f8a8fc"
LOCAL = WORK / "qwen3.5-2b"
if not (LOCAL / "config.json").exists():
    try:
        from huggingface_hub import snapshot_download
        snapshot_download("Qwen/Qwen3.5-2B", revision=REVISION, local_dir=str(LOCAL))
    except Exception as e:
        print("HF download failed, copying mirror:", e, flush=True)
        _src = next(Path("/kaggle/input").rglob("SOURCE.txt"))
        shutil.copytree(_src.parent, LOCAL, dirs_exist_ok=True)
MODEL = str(LOCAL)
print("model path:", MODEL, flush=True)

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


# Kaggle's preinstalled transformers (5.20) and peft (0.21) support Qwen3.5. Optional fast kernels for
# its linear-attention layers are tried only if internet is on; evaluation still works without them.
# causal-conv1d is skipped: it compiles CUDA code (27 min on Kaggle) and its PyTorch fallback is cheap.
# flash-linear-attention is pure Triton and installs in seconds. Kaggle's torchao 0.10 is too old for
# peft 0.21 and crashes LoRA injection, so it is removed (nothing here uses it).
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--timeout", "20", "flash-linear-attention"], cwd=REPO)
subprocess.run([sys.executable, "-m", "pip", "uninstall", "-y", "-q", "torchao"], cwd=REPO)
import torch
print("cuda:", torch.cuda.is_available(), torch.cuda.device_count(), flush=True)
if not torch.cuda.is_available():
    raise SystemExit("No GPU attached: the Kaggle account needs phone verification. Stopping before any work.")

JOBS_FILE = "jobs_b.json"
for job in json.loads((REPO / JOBS_FILE).read_text()):
    if job["kind"] == "train":
        # flash-linear-attention's backward kernel needs 69,640 bytes of shared memory; a T4 has 65,536
        # (Triton OutOfResources, run 3). Train with transformers' PyTorch gated-delta fallback instead,
        # then reinstall fla so arm B is evaluated with the same kernels as arm A.
        subprocess.run([sys.executable, "-m", "pip", "uninstall", "-y", "-q", "flash-linear-attention", "fla-core"], cwd=REPO)
        sh([sys.executable, "scripts/06_train_lora.py", "--model", MODEL, "--train", job["train"],
            "--out", str(WORK / "adapters" / job["arm"])])
    else:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--timeout", "20", "flash-linear-attention"], cwd=REPO)
        cmd = [sys.executable, "scripts/05_evaluate.py", "--arm", job["arm"], "--model", MODEL,
               "--splits", *job["splits"], "--data", "data/frozen", "--out", str(WORK / "results"),
               "--dtype", job.get("dtype", "float16"), "--batch-size", str(job.get("batch_size", 16))]
        if job.get("adapter"):
            cmd += ["--adapter", job["adapter"]]
        if job.get("limit"):
            cmd += ["--limit", str(job["limit"])]
        sh(cmd)
