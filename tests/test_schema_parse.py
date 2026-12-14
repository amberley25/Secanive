from sentinel.eval.parse import parse_output, quote_is_verbatim


def test_valid_output():
    t, errs = parse_output('{"verdict":"malicious","evidence":[{"line":2,"quote":"x"}],"rationale":"r","missing_evidence":null}', 3)
    assert t.verdict == "malicious" and errs == []


def test_think_and_fence_stripped():
    raw = '<think>hmm {not json}</think>```json\n{"verdict":"benign","evidence":[],"rationale":"","missing_evidence":null}\n```'
    t, errs = parse_output(raw, 4)
    assert t.verdict == "benign" and errs == []


def test_invalid_outputs_flagged():
    assert parse_output("no json here", 3)[0] is None
    assert parse_output('{"verdict": "malicious", "evidence": [', 3)[0] is None
    _, errs = parse_output('{"verdict":"benign","evidence":[{"line":1,"quote":"a"}]}', 3)
    assert errs
    _, errs = parse_output('{"verdict":"malicious","evidence":[{"line":9,"quote":"a"}]}', 3)
    assert errs
    _, errs = parse_output('{"verdict":"maybe","evidence":[]}', 3)
    assert errs


def test_braces_inside_strings():
    t, _ = parse_output('{"verdict":"malicious","evidence":[{"line":1,"quote":"a}b{"}],"rationale":"","missing_evidence":null}', 2)
    assert t.evidence[0].quote == "a}b{"


def test_quote_verbatim():
    assert quote_is_verbatim("cmd=x", "host=a cmd=x")
    assert not quote_is_verbatim("cmd=y", "host=a cmd=x")
    assert not quote_is_verbatim("  ", "host")
