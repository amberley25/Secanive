"""Recorded-prediction views and the live-model path, on a synthetic results fixture.

The fixture is built in a temp dir from the frozen gold targets (arm "B") and a
mix of junk and wrong answers (arm "A"). It only exercises the plumbing; it is
never written to results/ and is not a model result.
"""
from __future__ import annotations

import importlib
import json
import os
from pathlib import Path

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

from sentinel.eval.metrics import score_one, summary  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def _write(results: Path, arm: str, split: str, gen):
    rows = [json.loads(l) for l in (ROOT / "data" / "frozen" / f"{split}.jsonl").open()]
    d = results / "kaggle" / arm
    d.mkdir(parents=True, exist_ok=True)
    scored = []
    with (d / f"{split}.predictions.jsonl").open("w") as f:
        for i, r in enumerate(rows):
            g = gen(i, r)
            s = score_one(r, g)
            scored.append(s)
            f.write(json.dumps({"window_id": r["window_id"], "generation": g, "gold": s.gold, "pred": s.pred,
                                "valid_json": s.valid_json, "evidence_correct": s.evidence_correct,
                                "quotes_verbatim": s.quotes_verbatim}) + "\n")
    m = summary(scored)
    if arm == "A":
        m["macro_f1"] = 0.99   # a notebook summary that disagrees with its own raw outputs
    (d / f"{split}.metrics.json").write_text(json.dumps(m))


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    res = tmp_path_factory.mktemp("results")
    for split in ("test_id",):
        _write(res, "B", split, lambda i, r: r["target"])

        def junk(i, r):
            if i % 3 == 0:
                return "I think this is fine."                       # unparseable
            if r["verdict"] == "insufficient_evidence":
                return json.dumps({"verdict": "malicious", "evidence": [{"line": r["evidence_lines"][0], "quote": "made up"}],
                                   "rationale": "x", "missing_evidence": None})   # confident wrong + fake quote
            return r["target"]
        _write(res, "A", split, junk)
    os.environ.update(SENTINEL_RESULTS_DIR=str(res), SENTINEL_NO_DOTENV="1",
                      SENTINEL_DB_PATH=str(tmp_path_factory.mktemp("db") / "t.db"))
    os.environ.pop("SENTINEL_MODEL", None)
    import sentinel.api.main as main
    importlib.reload(main)
    yield TestClient(main.app)
    os.environ.pop("SENTINEL_RESULTS_DIR")


def test_results_listing_and_derived(client):
    r = client.get("/api/results").json()
    assert [(x["arm"], x["split"]) for x in r] == [("A", "test_id"), ("B", "test_id")]
    b = r[1]
    assert b["metrics"]["macro_f1"] == 1.0 and b["derived"]["invalid_count"] == 0
    a = r[0]["derived"]
    assert a["invalid_count"] == 214 and a["confident_wrong_on_insufficient"] > 0


def test_evaluation_has_results_and_paired_comparison(client):
    ev = client.get("/api/evaluation").json()
    assert ev["has_results"] is True and ev["status"] == "measured"
    c = ev["comparisons"]["test_id"]
    assert c["n"] == 642 and c["metrics"]["macro_f1"]["delta"] > 0


def test_window_detail_shows_both_arms_with_quote_checks(client):
    ins = client.get("/api/results/windows", params={"split": "test_id", "gold": "insufficient_evidence",
                                                    "arm": "A", "outcome": "wrong"}).json()
    assert ins["total"] > 0 and ins["arms"] == ["A", "B"]
    d = client.get(f"/api/datasets/astraea-sentinel-v1/windows/{ins['items'][0]['window_id']}").json()
    mp = {p["arm"]: p for p in d["model_predictions"]}
    assert mp["A"]["pred"] == "malicious" and mp["A"]["output"]["evidence"][0]["verified"] is False
    assert mp["B"]["correct"] and all(e["verified"] for e in mp["B"]["output"]["evidence"])


def test_invalid_output_is_shown_not_repaired(client):
    inv = client.get("/api/results/windows", params={"split": "test_id", "arm": "A", "outcome": "invalid"}).json()
    assert inv["total"] == 214
    d = client.get(f"/api/datasets/astraea-sentinel-v1/windows/{inv['items'][0]['window_id']}").json()
    a = next(p for p in d["model_predictions"] if p["arm"] == "A")
    assert a["output"] is None and a["valid_json"] is False and a["raw"] == "I think this is fine."


def test_no_predictions_for_splits_without_files(client):
    d = client.get("/api/datasets/astraea-sentinel-v1/windows/test_ood-00001").json()
    assert d["model_predictions"] == []


def test_live_model_not_configured_refuses_without_fallback(client):
    st = client.get("/api/status").json()
    assert st["live_model"]["state"] == "not_configured"
    r = client.post("/api/analyze", json={"text": "a\nb", "analyzer": "model"})
    assert r.status_code == 503 and "demo" in r.json()["detail"]


def test_model_window_result_never_invents_a_verdict():
    from sentinel.api.inference import LiveModel, model_window_result
    m = LiveModel()
    lines = ["ok", "EventID=4697 ServiceFileName=C:\\Windows\\Temp\\x.exe"]
    bad = model_window_result(lines, "```json\n{\"verdict\": \"malicious\"", 1.0, m)
    assert bad["output"] is None and bad["contract_valid"] is False and bad["raw_output"].startswith("```json")
    good = model_window_result(lines, json.dumps({"verdict": "malicious", "evidence": [{"line": 2, "quote": "C:\\Windows\\Temp\\x.exe"}],
                                                  "rationale": "temp service", "missing_evidence": None}), 1.0, m)
    assert good["output"]["verdict"] == "malicious" and good["evidence_check"][0]["verified"]
    assert good["is_model_prediction"] and good["lines"][1]["is_evidence"]


def test_metrics_are_recomputed_from_raw_generations_not_notebook_summary(client):
    a = client.get("/api/results").json()[0]
    assert a["harness_metrics"]["macro_f1"] == 0.99
    assert a["metrics"]["macro_f1"] < 0.9          # the app's own re-scoring wins
    assert a["metrics"]["invalid_outputs"] == 214  # invalid answers stay in the denominator
    assert a["coverage"] == {"predicted": 642, "split_size": 642, "unknown_ids": 0, "missing": 0, "complete": True}
    lo, hi = a["ci95"]["macro_f1"]
    assert lo <= a["metrics"]["macro_f1"] <= hi


def test_models_marked_evaluated_only_from_recorded_predictions(client):
    ms = {m["arm"]: m for m in client.get("/api/models").json()["models"]}
    assert ms["B"]["status"] == "evaluated" and ms["B"]["results"]["test_id"]["macro_f1"] == 1.0
    assert ms["A"]["results"]["test_id"]["invalid_outputs"] == 214


def test_every_get_route_answers(client):
    """Smoke: each parameter-free GET route returns 200 with results present."""
    import sentinel.api.main as main
    paths = [r.path for r in main.app.routes if getattr(r, "methods", None) and "GET" in r.methods
             and "{" not in r.path and r.path.startswith("/api")]
    assert len(paths) > 10
    for p in paths:
        if p == "/api/search":
            p += "?q=mimikatz"
        assert client.get(p).status_code == 200, p
    ov = client.get("/api/overview").json()
    assert {m["arm"]: m["macro_f1"] for m in ov["models"]}["B"] == {"test_id": 1.0}


class _StubModel:
    """Stands in for a loaded model so the API path can be tested without weights."""
    state, arm, model_id = "ready", "B", "stub"

    def __init__(self, answer):
        self.answer = answer

    def info(self):
        return {"state": "ready", "model": "stub", "adapter": True, "arm": "B"}

    def generate(self, lines):
        if self.answer is TimeoutError:
            raise TimeoutError("model timed out after 1 s")
        return self.answer(lines), 0.1


def _with_live(stub):
    import sentinel.api.main as main
    old = main.live
    main.live = stub
    return main, old


def test_live_model_valid_garbage_and_timeout(client):
    logs = "a=1 user=bob action=login\nb=2 user=bob cmd=<not collected>"
    good = lambda lines: json.dumps({"verdict": "insufficient_evidence", "evidence": [{"line": 2, "quote": "cmd=<not collected>"}],
                                     "rationale": "decisive field missing", "missing_evidence": "the command"})
    main, old = _with_live(_StubModel(good))
    try:
        r = client.post("/api/analyze", json={"text": logs, "analyzer": "model"}).json()
        assert r["mode"] == "model" and r["saved"] is True and r["verdict"] == "insufficient_evidence"
        w = r["windows"][0]
        assert w["is_model_prediction"] and w["evidence_check"][0]["verified"] is True
        main.live = _StubModel(lambda lines: "Sure! It's malicious.")
        r = client.post("/api/analyze", json={"text": logs, "analyzer": "model"}).json()
        assert r["saved"] is False and r["verdict"] is None and r["id"] is None
        assert r["windows"][0]["output"] is None and r["windows"][0]["raw_output"] == "Sure! It's malicious."
        main.live = _StubModel(TimeoutError)
        resp = client.post("/api/analyze", json={"text": logs, "analyzer": "model"})
        assert resp.status_code == 504
    finally:
        main.live = old


def test_family_breakdown_marks_families_absent_from_training(client):
    b = client.get("/api/evaluation").json()["by_family"]["test_id"]
    fams = {f["family"]: f for f in b["families"]}
    assert fams["azure_contributor_grant"]["in_train"] is False
    assert all(f["in_train"] for k, f in fams.items() if k != "azure_contributor_grant")
    s = b["summary"]["B"]                      # B = gold answers in this fixture
    assert s["unseen_malicious_detected"] == s["unseen_malicious_n"] == 76
