import random

from sentinel.data.windows import build_windows

BENIGN = [(f"b{i}", f"host=web{i} pid={i} ok") for i in range(50)]
MAL = [(f"m{i}", f"host=ws{i} CommandLine=\"evil {i}\"") for i in range(50)]


def one_window(verdict: str):
    ws = build_windows(BENIGN, MAL, 30, {"benign": 0.4, "malicious": 0.4, "insufficient_evidence": 0.2},
                       4, 8, 0.0, random.Random(3), "h")
    return next(w for w in ws if w.verdict == verdict)
