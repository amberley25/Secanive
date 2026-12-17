"""Build training files for arms B (and later C) from the frozen windows with the v2 prompt.

The frozen files are read, never written. Each row: window_id, prompt (v2 user message built from
`lines`), completion, prompt_version. A header file records hashes for reproducibility.

  python scripts/03_build_arm_training.py --frozen data/frozen/train.jsonl --out data/arms
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from sentinel.schema import PROMPT_VERSION, SYSTEM_PROMPT, TEMPLATES, build_messages


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frozen", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--ids", type=Path, help="optional file of window_ids to keep (matched B/C)")
    a = ap.parse_args()
    keep = set(a.ids.read_text().split()) if a.ids else None
    a.out.mkdir(parents=True, exist_ok=True)
    out = a.out / "arm_b_train.jsonl"
    n = 0
    with out.open("w") as g:
        for line in a.frozen.open():
            r = json.loads(line)
            if keep is not None and r["window_id"] not in keep:
                continue
            user = build_messages(r["lines"])[1]["content"]
            g.write(json.dumps({"window_id": r["window_id"], "prompt": user, "completion": r["target"],
                                "prompt_version": PROMPT_VERSION}, ensure_ascii=False) + "\n")
            n += 1
    meta = {"rows": n, "prompt_version": PROMPT_VERSION,
            "prompt_template_sha256": hashlib.sha256((SYSTEM_PROMPT + TEMPLATES[PROMPT_VERSION]).encode()).hexdigest(),
            "frozen_sha256": hashlib.sha256(a.frozen.read_bytes()).hexdigest(),
            "output_sha256": hashlib.sha256(out.read_bytes()).hexdigest()}
    (a.out / "arm_b_train.meta.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
