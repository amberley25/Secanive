"""Fast, exact replicas of sentinel.eval.metrics.bootstrap_ci and paired_bootstrap.

The reference functions rebuild a full summary for every resample, which takes
minutes per split on a laptop CPU. Here the resample indices are drawn with the
same random.Random(seed).randrange calls in the same order, the per-window facts
are counted with numpy, and each metric is finished with the same integer
arithmetic as the reference. The results are therefore identical, not
approximately equal (tests/test_fastboot.py checks this against the reference).
"""
from __future__ import annotations

import random
from functools import lru_cache

import numpy as np

from sentinel.eval.metrics import Scored
from sentinel.schema import VERDICTS


@lru_cache(maxsize=8)
def _indices(n: int, n_boot: int, seed: int) -> np.ndarray:
    rng = random.Random(seed)
    return np.array([[rng.randrange(n) for _ in range(n)] for _ in range(n_boot)], dtype=np.int32)


def _features(scored: list[Scored]) -> dict[str, np.ndarray]:
    f: dict[str, np.ndarray] = {}
    for c in VERDICTS:
        g = np.array([s.gold == c for s in scored])
        p = np.array([s.pred == c for s in scored])
        f[f"tp_{c}"], f[f"fp_{c}"], f[f"fn_{c}"] = g & p, ~g & p, g & ~p
    f["valid"] = np.array([bool(s.valid_json) for s in scored])
    f["ev_has"] = np.array([s.evidence_correct is not None for s in scored])
    f["ev_ok"] = np.array([s.evidence_correct is True for s in scored])
    f["qv_has"] = np.array([s.quotes_verbatim is not None for s in scored])
    f["qv_ok"] = np.array([s.quotes_verbatim is True for s in scored])
    f["ins"] = np.array([s.gold == "insufficient_evidence" for s in scored])
    f["ins_conf"] = f["ins"] & np.array([s.pred in ("benign", "malicious") for s in scored])
    return f


def _counts(f: dict[str, np.ndarray], idx: np.ndarray) -> dict[str, np.ndarray]:
    return {k: v[idx].sum(axis=1) for k, v in f.items()}


def _f1(tp: int, fp: int, fn: int) -> float:
    return 0.0 if tp == 0 else 2 * tp / (2 * tp + fp + fn)


def _metric(metric: str, c: dict[str, np.ndarray], i: int, n: int) -> float:
    g = lambda k: int(c[k][i])  # noqa: E731
    if metric == "macro_f1":
        f1s = [_f1(g(f"tp_{v}"), g(f"fp_{v}"), g(f"fn_{v}")) for v in VERDICTS if g(f"tp_{v}") + g(f"fn_{v}") > 0]
        return sum(f1s) / len(f1s) if f1s else 0.0
    if metric == "evidence_accuracy":
        return g("ev_ok") / g("ev_has") if g("ev_has") else 0.0
    if metric == "valid_json_rate":
        return g("valid") / n if n else 0.0
    if metric == "insufficient_recall":
        tp, fn = g("tp_insufficient_evidence"), g("fn_insufficient_evidence")
        return tp / (tp + fn) if tp + fn else 0.0
    if metric == "insufficient_precision":
        tp, fp = g("tp_insufficient_evidence"), g("fp_insufficient_evidence")
        return tp / (tp + fp) if tp + fp else 0.0
    if metric == "confident_wrong_on_insufficient":
        return (g("ins_conf") / g("ins") if g("ins") else None) or 0.0
    if metric == "quote_verbatim_rate":
        return (g("qv_ok") / g("qv_has") if g("qv_has") else None) or 0.0
    raise KeyError(metric)


def bootstrap_cis(scored: list[Scored], metrics: tuple[str, ...], n_boot: int, seed: int = 0) -> dict[str, list[float]]:
    n = len(scored)
    c = _counts(_features(scored), _indices(n, n_boot, seed))
    out = {}
    for m in metrics:
        vals = sorted(_metric(m, c, i, n) for i in range(n_boot))
        out[m] = [vals[int(0.025 * n_boot)], vals[int(0.975 * n_boot) - 1]]
    return out


def paired(a: list[Scored], b: list[Scored], metrics: tuple[str, ...], n_boot: int, seed: int = 0) -> dict[str, dict]:
    ia = {s.window_id: s for s in a}
    ids = [s.window_id for s in b if s.window_id in ia]
    if len(ids) != len(a) or len(ids) != len(b):
        raise ValueError("paired bootstrap needs the same windows in both arms")
    ib = {s.window_id: s for s in b}
    sa, sb, n = [ia[i] for i in ids], [ib[i] for i in ids], len(ids)
    idx = _indices(n, n_boot, seed)
    ca, cb = _counts(_features(sa), idx), _counts(_features(sb), idx)
    full = np.arange(n)[None, :]
    fa, fb = _counts(_features(sa), full), _counts(_features(sb), full)
    out = {}
    for m in metrics:
        deltas = sorted(_metric(m, cb, i, n) - _metric(m, ca, i, n) for i in range(n_boot))
        out[m] = {"delta": _metric(m, fb, 0, n) - _metric(m, fa, 0, n),
                  "ci95": [deltas[int(0.025 * n_boot)], deltas[int(0.975 * n_boot) - 1]],
                  "p_le_0": sum(d <= 0 for d in deltas) / n_boot}
    return out
