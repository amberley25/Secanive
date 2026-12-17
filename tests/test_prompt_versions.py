import json
from pathlib import Path

import pytest

from sentinel.eval.parse import parse_output
from sentinel.schema import OUTPUT_FORMAT, PROMPT_VERSION, build_messages

FROZEN = Path(__file__).resolve().parents[1] / "data" / "frozen"


@pytest.mark.skipif(not FROZEN.exists(), reason="no frozen data")
def test_v1_reproduces_frozen_messages_exactly():
    for split in ("train", "dev", "test_id", "test_ood"):
        for line in (FROZEN / f"{split}.jsonl").open():
            r = json.loads(line)
            assert build_messages(r["lines"], "v1") == r["messages"], r["window_id"]


def test_v2_is_default_and_identical_for_every_arm():
    assert PROMPT_VERSION == "v2"
    m = build_messages(["x", "y"])
    assert OUTPUT_FORMAT.format() in m[1]["content"]
    for key in ("verdict", "evidence", "rationale", "missing_evidence", "malicious", "benign", "insufficient_evidence"):
        assert key in m[1]["content"]


@pytest.mark.skipif(not FROZEN.exists(), reason="no frozen data")
def test_frozen_targets_satisfy_the_v2_format_rules():
    for line in (FROZEN / "train.jsonl").open():
        r = json.loads(line)
        t, errs = parse_output(r["target"], len(r["lines"]))
        assert t is not None and not errs, r["window_id"]
