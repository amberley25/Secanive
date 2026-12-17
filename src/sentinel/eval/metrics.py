"""Scoring for all three arms. Invalid or unparseable output counts as wrong, never skipped.

Inputs per window: the frozen row (lines, verdict, evidence_lines) and the raw generation.
"""
from __future__ import annotations

import random
from dataclasses import dataclass

from sentinel.eval.parse import parse_output, quote_is_verbatim
from sentinel.schema import VERDICTS

INVALID = "invalid"  # predicted label when output is unparseable or breaks the contract


@dataclass
class Scored:
    window_id: str
    gold: str
    pred: str            # one of VERDICTS or INVALID
    valid_json: bool     # parsed AND contract holds
    evidence_correct: bool | None   # None for benign gold (no evidence expected)
    quotes_verbatim: bool | None    # None when no evidence cited


def score_one(row: dict, generation: str) -> Scored:
    lines, gold = row["lines"], row["verdict"]
    t, errs = parse_output(generation, len(lines))
    valid = t is not None and not errs
    pred = t.verdict if (t is not None and t.verdict in VERDICTS) else INVALID
    if not valid:
        pred = INVALID
    ev_ok = None
    if gold != "benign":
        ev_ok = bool(valid and sorted({e.line for e in t.evidence}) == sorted(row["evidence_lines"]))
    qv = None
    if t is not None and t.evidence:
        qv = all(1 <= e.line <= len(lines) and quote_is_verbatim(e.quote, lines[e.line - 1]) for e in t.evidence)
    return Scored(row["window_id"], gold, pred, valid, ev_ok, qv)


def _f1(tp: int, fp: int, fn: int) -> float:
    return 0.0 if tp == 0 else 2 * tp / (2 * tp + fp + fn)


def per_class(scored: list[Scored]) -> dict[str, dict[str, float]]:
    out = {}
    for c in VERDICTS:
        tp = sum(s.gold == c and s.pred == c for s in scored)
        fp = sum(s.gold != c and s.pred == c for s in scored)
        fn = sum(s.gold == c and s.pred != c for s in scored)
        out[c] = {"precision": tp / (tp + fp) if tp + fp else 0.0,
                  "recall": tp / (tp + fn) if tp + fn else 0.0,
                  "f1": _f1(tp, fp, fn), "support": tp + fn}
    return out


def macro_f1(scored: list[Scored]) -> float:
    """Macro over the three gold classes present; INVALID predictions are errors for every class."""
    pc = per_class(scored)
    present = [c for c in VERDICTS if pc[c]["support"] > 0]
    return sum(pc[c]["f1"] for c in present) / len(present) if present else 0.0


def confusion(scored: list[Scored]) -> dict[str, dict[str, int]]:
    cols = list(VERDICTS) + [INVALID]
    return {g: {p: sum(s.gold == g and s.pred == p for s in scored) for p in cols} for g in VERDICTS}


def confident_wrong_rate(scored: list[Scored]) -> float | None:
    """Share of insufficient_evidence windows answered with a confident benign or malicious verdict."""
    ins = [s for s in scored if s.gold == "insufficient_evidence"]
    return sum(s.pred in ("benign", "malicious") for s in ins) / len(ins) if ins else None


def summary(scored: list[Scored]) -> dict:
    n = len(scored)
    ev = [s.evidence_correct for s in scored if s.evidence_correct is not None]
    qv = [s.quotes_verbatim for s in scored if s.quotes_verbatim is not None]
    pc = per_class(scored)
    return {
        "n": n,
        "macro_f1": macro_f1(scored),
        "per_class": pc,
        "insufficient_precision": pc["insufficient_evidence"]["precision"],
        "insufficient_recall": pc["insufficient_evidence"]["recall"],
        "evidence_accuracy": sum(ev) / len(ev) if ev else 0.0,
        "quote_verbatim_rate": sum(qv) / len(qv) if qv else None,
        "valid_json_rate": sum(s.valid_json for s in scored) / n if n else 0.0,
        "invalid_output_rate": sum(s.pred == INVALID for s in scored) / n if n else 0.0,
        "invalid_outputs": sum(s.pred == INVALID for s in scored),
        "confident_wrong_on_insufficient": confident_wrong_rate(scored),
        "confusion": confusion(scored),
    }


METRICS = {
    "macro_f1": macro_f1,
    "evidence_accuracy": lambda s: summary(s)["evidence_accuracy"],
    "valid_json_rate": lambda s: summary(s)["valid_json_rate"],
    "insufficient_recall": lambda s: per_class(s)["insufficient_evidence"]["recall"],
    "insufficient_precision": lambda s: per_class(s)["insufficient_evidence"]["precision"],
    "confident_wrong_on_insufficient": lambda s: confident_wrong_rate(s) or 0.0,
    "quote_verbatim_rate": lambda s: summary(s)["quote_verbatim_rate"] or 0.0,
}


def bootstrap_ci(scored: list[Scored], metric: str, n_boot: int = 1000, seed: int = 0) -> tuple[float, float]:
    rng, f, n = random.Random(seed), METRICS[metric], len(scored)
    vals = sorted(f([scored[rng.randrange(n)] for _ in range(n)]) for _ in range(n_boot))
    return vals[int(0.025 * n_boot)], vals[int(0.975 * n_boot) - 1]


def paired_bootstrap(a: list[Scored], b: list[Scored], metric: str, n_boot: int = 1000, seed: int = 0) -> dict:
    """Difference b - a on the same windows, resampled together. Returns delta, 95% CI and P(delta <= 0)."""
    ia = {s.window_id: s for s in a}
    ids = [s.window_id for s in b if s.window_id in ia]
    if len(ids) != len(a) or len(ids) != len(b):
        raise ValueError("paired bootstrap needs the same windows in both arms")
    ib, f, rng, n = {s.window_id: s for s in b}, METRICS[metric], random.Random(seed), len(ids)
    deltas = []
    for _ in range(n_boot):
        pick = [ids[rng.randrange(n)] for _ in range(n)]
        deltas.append(f([ib[i] for i in pick]) - f([ia[i] for i in pick]))
    deltas.sort()
    return {"delta": f([ib[i] for i in ids]) - f([ia[i] for i in ids]),
            "ci95": (deltas[int(0.025 * n_boot)], deltas[int(0.975 * n_boot) - 1]),
            "p_le_0": sum(d <= 0 for d in deltas) / n_boot}
