"""Hand-written shortcut rules. If any of these scores well, the test set leaks.

Used twice: by the audit (on raw Astraea) and as a gate (on every frozen test set).
Each rule maps a window (list of lines) to a predicted verdict.
"""
from __future__ import annotations

import re
from collections.abc import Callable

from sklearn.metrics import f1_score

from sentinel.data.canonicalize import MITRE, NARRATIVE

Y2026 = re.compile(r"\b2026[-/]\d{2}[-/]\d{2}")
REDACTION = re.compile(r"<not collected>|<redacted>")


def _bin(flag: bool) -> str:
    return "malicious" if flag else "benign"


RULES: dict[str, Callable[[list[str]], str]] = {
    "single_line": lambda w: _bin(len(w) == 1),
    "year_2026": lambda w: _bin(any(Y2026.search(x) for x in w)),
    "mitre_string": lambda w: _bin(any(MITRE.search(x) for x in w)),
    "narrative_words": lambda w: _bin(any(NARRATIVE.search(x) for x in w)),
    "year_or_mitre": lambda w: _bin(any(Y2026.search(x) or MITRE.search(x) for x in w)),
    # specific to our construction: does the redaction token alone give away the class?
    "redaction_token": lambda w: "insufficient_evidence" if any(REDACTION.search(x) for x in w) else "benign",
    "two_plus_redactions": lambda w: "insufficient_evidence" if sum(len(REDACTION.findall(x)) for x in w) >= 2 else "benign",
    "longest_line": lambda w: _bin(max(len(x) for x in w) > 300),
}


def score_rules(windows: list[list[str]], labels: list[str]) -> dict[str, float]:
    """Macro-F1 of each rule over the labels actually present."""
    out = {}
    present = sorted(set(labels))
    for name, rule in RULES.items():
        preds = [rule(w) for w in windows]
        out[name] = float(f1_score(labels, preds, labels=present, average="macro", zero_division=0))
    return out
