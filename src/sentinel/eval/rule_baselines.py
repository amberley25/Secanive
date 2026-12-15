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


def fit_format_probes(train_windows: list[list[str]], train_labels: list[str]) -> dict[str, Callable[[list[str]], str]]:
    """Shortcut probes fitted on TRAIN windows: can line format alone predict the verdict?

    For each format feature (line header, key-set), learn the class distribution
    of windows containing it. A test window is classified by its most
    label-skewed feature. If these probes score well on a test set, the
    pipeline leaks label information through line format.
    """
    from collections import Counter, defaultdict

    from sentinel.data.lines import header, keyset

    probes = {}
    for name, feat in (("format_header", header), ("format_keyset", keyset)):
        dist: dict[str, Counter] = defaultdict(Counter)
        for w, y in zip(train_windows, train_labels):
            for f in {feat(x) for x in w}:
                dist[f][y] += 1
        prior = Counter(train_labels).most_common(1)[0][0]

        def rule(w: list[str], dist=dist, feat=feat, prior=prior) -> str:
            best, best_skew = prior, 0.0
            for f in {feat(x) for x in w}:
                c = dist.get(f)
                if not c:
                    continue
                lab, cnt = c.most_common(1)[0]
                skew = cnt / sum(c.values())
                if skew > best_skew:
                    best, best_skew = lab, skew
            return best

        probes[name] = rule
    return probes


def score_with(rules: dict[str, Callable[[list[str]], str]], windows: list[list[str]], labels: list[str]) -> dict[str, float]:
    present = sorted(set(labels))
    return {name: float(f1_score(labels, [r(w) for w in windows], labels=present, average="macro", zero_division=0))
            for name, r in rules.items()}
