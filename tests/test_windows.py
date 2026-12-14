import random
from collections import defaultdict
from statistics import mean

from sentinel.data.targets import make_target
from sentinel.data.windows import REDACT_TOKEN, build_windows, redact_decisive

BENIGN = [(f"b{i}", f"host=web{i} pid={1000+i} action_ok user=svc{i%7} bytes={i*3}") for i in range(400)]
MAL = [(f"m{i}", f"host=ws{i} pid={2000+i} CommandLine=\"powershell -enc AAA{i}\" port=44{i%10}") for i in range(400)]
MIX = {"benign": 0.4, "malicious": 0.4, "insufficient_evidence": 0.2}


def build(n=600, seed=0):
    return build_windows(BENIGN, MAL, n, MIX, 4, 8, 0.8, random.Random(seed), "t")


def test_evidence_matches_construction():
    for w in build():
        if w.verdict == "benign":
            assert w.evidence_lines == []
        else:
            (i,) = w.evidence_lines
            line = w.lines[i - 1]
            assert "CommandLine" in line
            assert (REDACT_TOKEN in line) == (w.verdict == "insufficient_evidence")


def test_window_size_independent_of_class():
    by = defaultdict(list)
    for w in build(1500):
        by[w.verdict].append(len(w.lines))
    means = [mean(v) for v in by.values()]
    assert max(means) - min(means) < 0.35


def test_redaction_token_not_class_exclusive():
    seen = {w.verdict for w in build() if any(REDACT_TOKEN in x for x in w.lines)}
    assert seen == {"benign", "malicious", "insufficient_evidence"}


def test_evidence_position_uniform():
    pos = [w.evidence_lines[0] / len(w.lines) for w in build(1500) if w.evidence_lines]
    assert 0.4 < mean(pos) < 0.65


def test_malicious_lines_not_reused_within_split():
    ids = [w.malicious_line_id for w in build() if w.malicious_line_id]
    assert len(ids) == len(set(ids))


def test_redact_none_without_decisive_field():
    assert redact_decisive("host=a pid=3 bytes=9") is None


def test_targets_satisfy_contract():
    for w in build():
        make_target(w)  # asserts internally
