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
    {"id": "evidence_accuracy", "name": "Evidence accuracy", "desc": "Share of non-benign windows where the cited line numbers equal the gold evidence lines and quotes are verbatim."},
    {"id": "valid_json", "name": "Valid JSON", "desc": "Share of outputs that parse and satisfy the output contract (sentinel.schema.check_contract)."},
    {"id": "insufficient_f1", "name": "Insufficient-evidence F1", "desc": "F1 of the insufficient_evidence class alone."},
    {"id": "quote_validity", "name": "Quote validity", "desc": "Share of cited quotes that appear verbatim in the cited line."},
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

    def evaluation(self) -> dict:
        results = []
        d = self.s.results_dir
        if d.exists():
            for p in sorted(d.glob("*/*.json")):
                try:
                    r = json.loads(p.read_text())
                except json.JSONDecodeError:
                    continue
                results.append({"arm": p.parent.name, "split": p.stem, "path": str(p.relative_to(self.s.repo_root)), **r})
        return {"metrics": METRICS, "results": results, "has_results": bool(results),
                "status": "measured" if results else "pending",
                "note": None if results else "No model has been evaluated yet. Scores appear here only after an evaluation run writes results/<arm>/<split>.json."}
