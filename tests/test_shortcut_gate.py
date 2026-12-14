"""The shortcut gate.

1. On synthetic fixtures: the rules must detect a planted shortcut (sanity) and
   must stay near chance on windows built by our pipeline.
2. On real frozen test sets (when data/processed exists): every rule must stay
   at or below gate.max_rule_macro_f1 from configs/data.yaml.
"""
import json
import random
from pathlib import Path

import pytest
import yaml

from sentinel.data.windows import build_windows
from sentinel.eval.rule_baselines import score_rules

ROOT = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((ROOT / "configs/data.yaml").read_text())
MAX_F1 = CFG["gate"]["max_rule_macro_f1"]

BENIGN = [(f"b{i}", f"2024-0{1+i%9}-1{i%9}T00:00:00Z host=web{i} pid={i} bytes={i} ok") for i in range(600)]
MAL = [(f"m{i}", f"2024-0{1+i%9}-1{i%9}T00:00:00Z host=ws{i} pid={i} CommandLine=\"x{i}\"") for i in range(600)]
MIX = {"benign": 0.4, "malicious": 0.4, "insufficient_evidence": 0.2}


def test_rules_catch_a_planted_shortcut():
    leaky = [(lid, t + " | MITRE T1059") for lid, t in MAL]
    ws = build_windows(BENIGN, leaky, 500, MIX, 4, 8, 0.8, random.Random(0), "p")
    scores = score_rules([w.lines for w in ws], [w.verdict for w in ws])
    assert scores["mitre_string"] > MAX_F1


def test_pipeline_windows_pass_gate():
    ws = build_windows(BENIGN, MAL, 1000, MIX, 4, 8, 0.8, random.Random(0), "g")
    scores = score_rules([w.lines for w in ws], [w.verdict for w in ws])
    assert max(scores.values()) <= MAX_F1, scores


FROZEN = sorted((ROOT / "data/processed").glob("test_*.jsonl")) if (ROOT / "data/processed").exists() else []


@pytest.mark.skipif(not FROZEN, reason="no frozen test sets built yet")
@pytest.mark.parametrize("path", FROZEN, ids=lambda p: p.name)
def test_frozen_test_sets_pass_gate(path):
    rows = [json.loads(x) for x in path.read_text().splitlines() if x.strip()]
    scores = score_rules([r["lines"] for r in rows], [r["verdict"] for r in rows])
    assert max(scores.values()) <= MAX_F1, scores
