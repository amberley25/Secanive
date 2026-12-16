"""Recorded model predictions: real outputs of arms A and B on the frozen splits.

Reads what scripts/05_evaluate.py wrote (on Kaggle) and was committed under
results/: <root>/<arm>/<split>.predictions.jsonl and <split>.metrics.json,
where <root> is results/kaggle or results. Nothing here generates text or
alters a prediction: the raw generation is re-parsed with the same parser
the metrics used, and every quote is checked against its cited line.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from sentinel.eval.metrics import Scored, paired_bootstrap
from sentinel.eval.parse import parse_output, quote_is_verbatim

from .dataset import SPLITS, DatasetService

ARM_INFO = {
    "A": {"name": "Base Qwen3.5-2B", "short": "A · Base"},
    "B": {"name": "Standard fine-tuned Qwen3.5-2B (LoRA)", "short": "B · Fine-tuned"},
}
ARM_ORDER = ["A", "B"]


def arm_info(arm: str) -> dict:
    return {"arm": arm, **ARM_INFO.get(arm, {"name": f"Arm {arm}", "short": arm})}


class Predictions:
    def __init__(self, results_dir: Path, ds: DatasetService):
        self.dir = results_dir
        self.ds = ds

    def _roots(self) -> list[Path]:
        return [r for r in (self.dir / "kaggle", self.dir) if r.is_dir()]

    def _file(self, arm: str, split: str, kind: str) -> Path | None:
        for r in self._roots():
            p = r / arm / f"{split}.{kind}"
            if p.is_file():
                return p
        return None

    def available(self) -> list[dict]:
        """Every (arm, split) with a predictions file, test splits and dev alike."""
        seen, out = set(), []
        for r in self._roots():
            for p in sorted(r.glob("*/*.predictions.jsonl")):
                arm, split = p.parent.name, p.name.split(".")[0]
                if split not in SPLITS or (arm, split) in seen:
                    continue
                seen.add((arm, split))
                m = self._file(arm, split, "metrics.json")
                out.append({**arm_info(arm), "split": split, "path": str(p.relative_to(self.dir.parent)),
                            "metrics": json.loads(m.read_text()) if m else None,
                            "derived": derived(self.rows(arm, split))})
        out.sort(key=lambda x: (ARM_ORDER.index(x["arm"]) if x["arm"] in ARM_ORDER else 9, SPLITS.index(x["split"])))
        return out

    def rows(self, arm: str, split: str) -> dict[str, dict]:
        p = self._file(arm, split, "predictions.jsonl")
        return _load(str(p), p.stat().st_mtime_ns) if p else {}

    def arms_for(self, split: str) -> list[str]:
        return [a["arm"] for a in self.available() if a["split"] == split]

    def explain(self, window: dict, row: dict) -> dict:
        """Re-parse one raw generation and verify each quote against the window's own lines."""
        lines = window["lines"]
        t, errors = parse_output(row.get("generation") or "", len(lines))
        evidence = []
        if t is not None:
            for e in t.evidence:
                in_range = 1 <= e.line <= len(lines)
                evidence.append({"line": e.line, "quote": e.quote, "in_range": in_range,
                                 "verified": bool(in_range and quote_is_verbatim(e.quote, lines[e.line - 1])),
                                 "is_gold_line": e.line in window["evidence_lines"]})
        valid = t is not None and not errors
        return {
            "pred": row.get("pred"), "gold": window["verdict"],
            "correct": row.get("pred") == window["verdict"],
            "valid_json": valid, "errors": errors,
            "evidence_correct": row.get("evidence_correct"), "quotes_verbatim": row.get("quotes_verbatim"),
            "output": ({"verdict": t.verdict, "rationale": t.rationale, "missing_evidence": t.missing_evidence,
                        "evidence": evidence} if t is not None else None),
            "raw": row.get("generation") or "",
        }

    def for_window(self, window: dict) -> list[dict]:
        out = []
        for arm in self.arms_for(window["split"]):
            r = self.rows(arm, window["split"]).get(window["window_id"])
            if r is not None:
                out.append({**arm_info(arm), **self.explain(window, r)})
        return out

    def browse(self, split: str, arm: str | None, outcome: str | None, gold: str | None, page: int, size: int) -> dict:
        arms = self.arms_for(split)
        preds = {a: self.rows(a, split) for a in arms}
        items = []
        for w in self.ds.windows(split):
            per = {a: preds[a].get(w["window_id"]) for a in arms}
            if not any(per.values()):
                continue
            if gold and w["verdict"] != gold:
                continue
            if arm and outcome:
                r = per.get(arm)
                if r is None:
                    continue
                kind = "invalid" if not r.get("valid_json") else ("correct" if r.get("pred") == w["verdict"] else "wrong")
                if outcome == "disagree":
                    vals = {x.get("pred") for x in per.values() if x}
                    if len(vals) < 2:
                        continue
                elif kind != outcome:
                    continue
            items.append({"window_id": w["window_id"], "gold": w["verdict"], "family": w["family"],
                          "preds": {a: (per[a] or {}).get("pred") for a in arms}})
        total = len(items)
        return {"split": split, "arms": arms, "total": total, "page": page, "page_size": size,
                "items": items[(page - 1) * size: page * size]}

    def comparison(self, split: str, a: str = "A", b: str = "B") -> dict | None:
        ra, rb = self.rows(a, split), self.rows(b, split)
        if not ra or not rb or set(ra) != set(rb):
            return None
        fa, fb = self._file(a, split, "predictions.jsonl"), self._file(b, split, "predictions.jsonl")
        return _compare(str(fa), str(fb), a, b, fa.stat().st_mtime_ns, fb.stat().st_mtime_ns)


def derived(rows: dict[str, dict]) -> dict:
    """Metrics computed here from the recorded rows, in addition to the harness's metrics.json."""
    n = len(rows)
    ins = [r for r in rows.values() if r.get("gold") == "insufficient_evidence"]
    confident_wrong = [r for r in ins if r.get("valid_json") and r.get("pred") in ("malicious", "benign")]
    invalid = sum(not r.get("valid_json") for r in rows.values())
    return {"n": n, "invalid_count": invalid, "invalid_rate": invalid / n if n else None,
            "insufficient_n": len(ins),
            "confident_wrong_on_insufficient": len(confident_wrong),
            "confident_wrong_rate_on_insufficient": len(confident_wrong) / len(ins) if ins else None}


def _scored(rows: dict[str, dict]) -> list[Scored]:
    return [Scored(wid, r.get("gold"), r.get("pred"), bool(r.get("valid_json")), r.get("evidence_correct"),
                   r.get("quotes_verbatim")) for wid, r in sorted(rows.items())]


@lru_cache(maxsize=32)
def _load(path: str, _mtime: int) -> dict[str, dict]:
    out = {}
    with open(path) as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                out[r["window_id"]] = r
    return out


@lru_cache(maxsize=16)
def _compare(pa: str, pb: str, a: str, b: str, _ma: int = 0, _mb: int = 0) -> dict:
    ra = _load(pa, Path(pa).stat().st_mtime_ns)
    rb = _load(pb, Path(pb).stat().st_mtime_ns)
    sa, sb = _scored(ra), _scored(rb)
    out = {"a": a, "b": b, "n": len(sa), "metrics": {}}
    for m in ("macro_f1", "evidence_accuracy", "valid_json_rate", "insufficient_recall"):
        r = paired_bootstrap(sa, sb, m, n_boot=1000, seed=0)
        out["metrics"][m] = {"delta": r["delta"], "ci95": list(r["ci95"]), "p_le_0": r["p_le_0"]}
    return out
