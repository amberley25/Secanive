import json

from sentinel.eval.metrics import INVALID, bootstrap_ci, macro_f1, paired_bootstrap, score_one, summary

LINES = ["a ok", "b evil.exe -enc AAA", "c ok"]


def row(wid, verdict, ev):
    return {"window_id": wid, "lines": LINES, "verdict": verdict, "evidence_lines": ev}


def gen(verdict, ev=(), quote=None, missing=None):
    return json.dumps({"verdict": verdict, "evidence": [{"line": l, "quote": quote or LINES[l - 1][:5]} for l in ev],
                       "rationale": "r", "missing_evidence": missing})


def test_perfect_prediction():
    s = score_one(row("w1", "malicious", [2]), gen("malicious", [2], "evil.exe"))
    assert s.pred == "malicious" and s.valid_json and s.evidence_correct and s.quotes_verbatim


def test_unparseable_is_invalid_not_skipped():
    s = score_one(row("w1", "benign", []), "I think it is fine")
    assert s.pred == INVALID and not s.valid_json
    assert macro_f1([s]) == 0.0


def test_contract_break_is_invalid():
    # benign must cite no evidence
    s = score_one(row("w1", "benign", []), gen("benign", [1]))
    assert s.pred == INVALID


def test_wrong_evidence_and_made_up_quote():
    s = score_one(row("w1", "malicious", [2]), gen("malicious", [3], "not in line"))
    assert s.pred == "malicious" and s.evidence_correct is False and s.quotes_verbatim is False


def test_summary_and_cis():
    rows = [row(f"w{i}", v, e) for i, (v, e) in enumerate([("benign", []), ("malicious", [2]), ("insufficient_evidence", [2])] * 10)]
    good = [score_one(r, gen(r["verdict"], r["evidence_lines"], missing="cmd" if r["verdict"] == "insufficient_evidence" else None)) for r in rows]
    bad = [score_one(r, "nope") for r in rows]
    s = summary(good)
    assert s["macro_f1"] == 1.0 and s["valid_json_rate"] == 1.0 and s["evidence_accuracy"] == 1.0
    lo, hi = bootstrap_ci(good, "macro_f1", n_boot=200)
    assert lo == hi == 1.0
    p = paired_bootstrap(bad, good, "macro_f1", n_boot=200)
    assert p["delta"] == 1.0 and p["p_le_0"] == 0.0


def test_confident_wrong_and_invalid_counts():
    rows = [row("w1", "insufficient_evidence", [2]), row("w2", "insufficient_evidence", [2]), row("w3", "benign", [])]
    gens = [gen("malicious", [2], "evil.exe"), "garbage", gen("benign")]
    s = summary([score_one(r, g) for r, g in zip(rows, gens)])
    assert s["confident_wrong_on_insufficient"] == 0.5
    assert s["invalid_outputs"] == 1 and abs(s["invalid_output_rate"] - 1 / 3) < 1e-9
