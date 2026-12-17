"""Download Astraea at a pinned revision and record a manifest (sha256 per file).

Usage: python scripts/00_download.py [--revision SHA] [--out data/raw]
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from huggingface_hub import HfApi, hf_hub_download

REPO = "auren-research/astraea-unified-threat"
FILES = ["README.md", "train.parquet", "val.parquet", "test.parquet", "astraea-unified-threat.parquet"]


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--revision", default=None)
    ap.add_argument("--out", default="data/raw")
    a = ap.parse_args()
    rev = a.revision or HfApi().dataset_info(REPO).sha
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {"repo": REPO, "revision": rev, "files": {}}
    for f in FILES:
        p = Path(hf_hub_download(REPO, f, repo_type="dataset", revision=rev, local_dir=out))
        manifest["files"][f] = {"sha256": sha256(p), "bytes": p.stat().st_size}
        print(f, manifest["files"][f])
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("revision", rev)


if __name__ == "__main__":
    main()
