"""The app's fast bootstrap must equal the reference implementation exactly."""
import random

from sentinel.api import fastboot
from sentinel.eval.metrics import INVALID, Scored, bootstrap_ci, paired_bootstrap

MS = ("macro_f1", "evidence_accuracy", "valid_json_rate", "insufficient_recall", "insufficient_precision",
      "confident_wrong_on_insufficient", "quote_verbatim_rate")


def _fake(n, seed):
    r = random.Random(seed)
    out = []
    for i in range(n):
        g = r.choice(["malicious", "benign", "insufficient_evidence"])
        p = r.choice(["malicious", "benign", "insufficient_evidence", INVALID])
        out.append(Scored(f"w{i}", g, p, p != INVALID, None if g == "benign" else r.random() < .5,
                          r.choice([None, True, False])))
    return out


def test_bootstrap_ci_identical():
    sc = _fake(120, 1)
    fast = fastboot.bootstrap_cis(sc, MS, 200)
    for m in MS:
        assert fast[m] == list(bootstrap_ci(sc, m, n_boot=200)), m


def test_paired_identical():
    a, b = _fake(90, 2), _fake(90, 3)
    random.Random(4).shuffle(b)
    fast = fastboot.paired(a, b, MS, 200)
    for m in MS:
        ref = paired_bootstrap(a, b, m, n_boot=200)
        assert fast[m] == {"delta": ref["delta"], "ci95": list(ref["ci95"]), "p_le_0": ref["p_le_0"]}, m
