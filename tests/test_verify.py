import json

from sentinel.data.targets import target_json
from sentinel.refine.verify import gate, verify_row
from sentinel.schema import format_logs
from tests_helpers import one_window


def test_correct_row_accepted():
    w = one_window("malicious")
    assert verify_row(w, format_logs(w.lines), target_json(w)) == []


def test_each_failure_detected():
    w = one_window("malicious")
    good = json.loads(target_json(w))
    ctx = format_logs(w.lines)
    assert "context_changed" in verify_row(w, ctx + " extra", target_json(w))
    assert "unparseable" in verify_row(w, ctx, "sorry")
    bad = dict(good, verdict="benign", evidence=[])
    assert "verdict_mismatch" in verify_row(w, ctx, json.dumps(bad))
    other = 1 if good["evidence"][0]["line"] != 1 else 2
    bad = dict(good, evidence=[{"line": other, "quote": w.lines[other - 1]}])
    assert "evidence_mismatch" in verify_row(w, ctx, json.dumps(bad))
    bad = dict(good, evidence=[dict(good["evidence"][0], quote="invented text")])
    assert "quote_not_verbatim" in verify_row(w, ctx, json.dumps(bad))


def test_gate_counts():
    w = one_window("benign")
    keep, why = gate([(w, format_logs(w.lines), target_json(w)), (w, "x", "y")])
    assert keep == [0] and why["accepted"] == 1 and why["total"] == 2
