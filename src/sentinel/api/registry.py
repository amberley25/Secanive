"""Model, experiment and evaluation registries (read-only JSON files).

Evaluation results are read from results/<arm>/<split>.json only. If none
exist, the API says so: the UI must never show a score that was not measured.
"""
from __future__ import annotations

import json
from pathlib import Path

from .settings import Settings

METRICS = [
    {"id": "macro_f1", "name": "Macro-F1", "desc": "Mean F1 over benign, malicious and insufficient_evidence."},
    {"id": "evidence_accuracy", "name": "Evidence accuracy", "desc": "Share of malicious and insufficient-evidence windows where the cited line numbers equal the gold evidence lines."},
    {"id": "valid_json_rate", "name": "Valid JSON", "desc": "Share of outputs that parse and satisfy the output contract (sentinel.schema.check_contract)."},
    {"id": "insufficient_recall", "name": "Insufficient recall", "desc": "Share of insufficient-evidence windows the model flagged as such."},
    {"id": "quote_verbatim_rate", "name": "Verbatim quotes", "desc": "Share of answers citing evidence whose quotes all appear verbatim in the cited lines."},
    {"id": "confident_wrong_rate_on_insufficient", "name": "Confident wrong calls", "desc": "Share of insufficient-evidence windows answered malicious or benign."},
]


def _read(p: Path) -> dict:
    return json.loads(p.read_text()) if p.exists() else {}


class Registry:
    def __init__(self, s: Settings):
        self.s = s

    def models(self) -> dict:
        return _read(self.s.models_registry) or {"models": []}

    def experiments(self) -> dict:
        return _read(self.s.experiments_registry) or {"experiments": []}

    def evaluation(self, available: list[dict]) -> dict:
        """Measured results only: (arm, split) pairs with a predictions file written by the harness."""
        results = [{"arm": a["arm"], "name": a["name"], "split": a["split"], "path": a["path"],
                    "metrics": a["metrics"], "ci95": a["ci95"], "coverage": a["coverage"],
                    "harness_metrics": a["harness_metrics"], "derived": a["derived"]} for a in available]
        tests = [r for r in results if r["split"] in ("test_id", "test_ood")]
        return {"metrics": METRICS, "results": results, "has_results": bool(tests), "has_dev_only": bool(results) and not tests,
                "status": "measured" if tests else "pending",
                "note": None if tests else "No model has been evaluated on the test sets yet. Scores appear here only after "
                                           "the evaluation harness writes results/kaggle/<arm>/<split>.predictions.jsonl."}
