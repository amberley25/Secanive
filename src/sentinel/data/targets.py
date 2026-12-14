"""Templated target JSON for standard SFT (arm B).

Rationales are deliberately plain templates: arm B tests what the model learns
from correct labels and evidence alone; arm C tests whether Adaption-refined
instructions/rationales add anything beyond that.
"""
from __future__ import annotations

import json

from sentinel.data.windows import Window
from sentinel.schema import Evidence, Triage, check_contract


def make_target(w: Window) -> Triage:
    ev = [Evidence(line=i, quote=w.lines[i - 1]) for i in w.evidence_lines]
    if w.verdict == "benign":
        t = Triage("benign", [], "No line shows malicious activity; all lines are routine.", None)
    elif w.verdict == "malicious":
        t = Triage("malicious", ev, f"Line {ev[0].line} shows the malicious activity.", None)
    else:
        t = Triage("insufficient_evidence", ev,
                   f"Line {ev[0].line} is suspicious but its decisive fields were not collected.",
                   "The redacted fields on the cited line (e.g. command line, target or destination).")
    errs = check_contract(t, len(w.lines))
    assert not errs, (w.window_id, errs)
    return t


def target_json(w: Window) -> str:
    return json.dumps(make_target(w).to_dict(), ensure_ascii=False)
