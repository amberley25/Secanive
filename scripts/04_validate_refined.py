"""Validate Adaption-refined training rows (arm C) against construction ground truth.

Reads the frozen train split (never modified) and the Adaption download, joins on
window_id, applies the existing verify gate (sentinel.refine.verify) plus extra
quality checks, and writes accepted rows, per-row reasons and a summary.

  python scripts/04_validate_refined.py --frozen data/frozen/train.jsonl \
      --refined data/refined/adaption_train_v1_raw.jsonl --out data/refined
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import statistics as st
from collections import Counter
from pathlib import Path

from sentinel.data.windows import Window
from sentinel.eval.parse import parse_output
from sentinel.refine.verify import verify_row

LOGS = re.compile(r"<logs>\n(.*?)\n</logs>", re.DOTALL)


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def user_prompt(r: dict) -> str:
    return next(m["content"] for m in r["messages"] if m["role"] == "user")


def pick(row: dict, *keys: str) -> str | None:
    for k in keys:
        v = row.get(k)
        if isinstance(v, str) and v.strip():
            return v
    return None


def describe(xs: list[float]) -> dict:
    if not xs:
        return {}
    return {"n": len(xs), "mean": round(st.mean(xs), 1), "median": st.median(xs), "min": min(xs), "max": max(xs)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frozen", type=Path, required=True)
    ap.add_argument("--refined", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)

    frozen_hash_before = sha(a.frozen)
    frozen = {r["window_id"]: r for r in map(json.loads, a.frozen.open())}
    refined = [json.loads(l) for l in a.refined.open()]

    reasons_per_row, accepted, why = {}, [], Counter()
    by_verdict = Counter()
    seen = Counter(r.get("window_id") for r in refined)
    len_before, len_after, rat_before, rat_after = [], [], [], []
    changed = 0
    for row in refined:
        wid = row.get("window_id")
        if wid not in frozen:
            reasons_per_row[str(wid)] = ["unknown_window_id"]; why["unknown_window_id"] += 1
            continue
        f = frozen[wid]
        w = Window(window_id=wid, lines=f["lines"], verdict=f["verdict"], evidence_lines=f["evidence_lines"])
        prompt = pick(row, "enhanced_prompt", "prompt", "original_prompt") or ""
        comp = pick(row, "enhanced_completion", "completion") or ""
        m = LOGS.search(prompt)
        ctx = m.group(1) if m else ""
        rs = verify_row(w, ctx, comp)
        if prompt.strip() != user_prompt(f).strip():
            rs.append("prompt_changed")
        if seen[wid] > 1:
            rs.append("duplicate_window_id")
        t, _ = parse_output(comp, len(w.lines))
        if t is not None and not t.rationale.strip():
            rs.append("empty_rationale")
        rs = sorted(set(rs))
        if rs:
            reasons_per_row[wid] = rs
            why.update(rs)
        else:
            accepted.append({"window_id": wid, "prompt": user_prompt(f), "completion": comp,
                             "verdict": f["verdict"], "family": f["family"]})
            by_verdict[f["verdict"]] += 1
        len_before.append(len(f["target"])); len_after.append(len(comp))
        if t is not None:
            rat_after.append(len(t.rationale))
        rat_before.append(len(json.loads(f["target"])["rationale"]))
        changed += comp.strip() != f["target"].strip()

    missing = sorted(set(frozen) - set(seen))
    rejected_ids = sorted(reasons_per_row)
    summary = {
        "frozen_file": str(a.frozen), "frozen_sha256": frozen_hash_before,
        "frozen_unchanged": sha(a.frozen) == frozen_hash_before,
        "refined_file": str(a.refined), "refined_sha256": sha(a.refined),
        "frozen_rows": len(frozen), "refined_rows": len(refined), "missing_from_refined": len(missing),
        "accepted": len(accepted), "rejected": len(rejected_ids),
        "rejection_reasons": dict(why.most_common()),
        "rejected_by_verdict": dict(Counter(frozen[w]["verdict"] for w in rejected_ids if w in frozen)),
        "rejected_by_family": dict(Counter(frozen[w]["family"] for w in rejected_ids if w in frozen).most_common()),
        "accepted_by_verdict": dict(by_verdict),
        "completion_changed_vs_template": changed,
        "distinct_completions_before": len({f["target"] for f in frozen.values()}),
        "distinct_completions_after": len({r["completion"] for r in accepted}),
        "completion_chars_before": describe(len_before), "completion_chars_after": describe(len_after),
        "rationale_chars_before": describe(rat_before), "rationale_chars_after": describe(rat_after),
    }
    (a.out / "accepted_window_ids.txt").write_text("\n".join(r["window_id"] for r in accepted) + "\n")
    with (a.out / "arm_c_train_accepted.jsonl").open("w") as g:
        for r in accepted:
            g.write(json.dumps(r, ensure_ascii=False) + "\n")
    (a.out / "rejections.json").write_text(json.dumps({"missing": missing, "rows": reasons_per_row}, indent=1))
    (a.out / "validation_summary.json").write_text(json.dumps(summary, indent=1))
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
