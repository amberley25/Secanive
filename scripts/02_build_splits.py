"""Build and freeze train / dev / test_id / test_ood windows.

Usage: python scripts/02_build_splits.py [--config configs/data.yaml] [--out data/frozen]

Steps (each is logged into the manifest):
1. explode Astraea LOG_CLS rows into canonical lines (sentinel.data.lines)
2. keep evident malicious lines, make benign twins and redacted forms (sentinel.data.twins)
3. assign every line to a split by template signature; OOD families/log types held out
4. build paired windows per split (sentinel.data.windows.build_paired_windows)
5. run the shortcut gate (hand rules + format probes fitted on train); fail if any exceeds the threshold
6. write JSONL + manifest with sha256 per file
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
import sys
from collections import Counter
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sentinel.data.lines import explode_lines, load_log_rows  # noqa: E402
from sentinel.data.split import assign_split  # noqa: E402
from sentinel.data.targets import target_json  # noqa: E402
from sentinel.data.twins import family_of, make_twin, redact_decisive_spans  # noqa: E402
from sentinel.data.windows import Special, build_paired_windows  # noqa: E402
from sentinel.eval.rule_baselines import RULES, fit_format_probes, score_with  # noqa: E402
from sentinel.schema import build_messages  # noqa: E402


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=str(ROOT / "configs/data.yaml"))
    ap.add_argument("--out", default=str(ROOT / "data/frozen"))
    a = ap.parse_args()
    cfg = yaml.safe_load(Path(a.config).read_text())
    seed = cfg["seed"]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    rows = load_log_rows([str(ROOT / f) for f in cfg["dataset"]["files"]])
    lines, stats = explode_lines(rows, seed, cfg["redate"]["start"], cfg["redate"]["end"])
    maxc = cfg["lines"]["max_chars"]
    n0 = len(lines)
    lines = lines[lines["text"].str.len() <= maxc]
    stats["over_max_chars_dropped"] = n0 - len(lines)

    sp = cfg["split"]
    ood_fam, ood_lt = set(sp["ood_families"]), set(sp["ood_log_types"])

    # --- specials (evident malicious + twin + redacted)
    mal = lines[lines["malicious"]].copy()
    mal["family"] = mal["text"].map(family_of)
    stats["malicious_lines"] = len(mal)
    stats["malicious_not_evident_dropped"] = int(mal["family"].isna().sum())
    mal = mal[mal["family"].notna()]
    specials: dict[str, list[Special]] = {"train": [], "dev": [], "test_id": [], "test_ood": []}
    for lid, txt, fam, sig in zip(mal["line_id"], mal["text"], mal["family"], mal["signature"]):
        r = random.Random(f"{seed}:{lid}")
        twin, red = make_twin(txt, r), redact_decisive_spans(txt)
        if twin is None or red is None:
            continue
        if fam in ood_fam:
            s = "test_ood"
        else:
            s = assign_split(sig, seed, sp["dev_frac"], sp["test_frac"])
            s = "test_id" if s == "test" else s
        specials[s].append(Special(lid, fam, txt, twin, red))
    stats["specials_per_split"] = {k: len(v) for k, v in specials.items()}
    stats["specials_family_per_split"] = {k: dict(Counter(x.family for x in v)) for k, v in specials.items()}

    # --- benign context lines
    ben = lines[~lines["malicious"]]
    pools: dict[str, list[tuple[str, str]]] = {k: [] for k in specials}
    for lid, txt, lt, sig in zip(ben["line_id"], ben["text"], ben["log_type"], ben["signature"]):
        if lt in ood_lt:
            pools["test_ood"].append((lid, txt))
            continue
        s = assign_split(sig, seed, sp["dev_frac"], sp["test_frac"])
        s = "test_id" if s == "test" else s
        pools[s].append((lid, txt))
    # OOD windows use OOD-family benign lines plus ID test benign lines (never train lines)
    pools["test_ood"] = pools["test_ood"] + pools["test_id"]
    stats["benign_pool_per_split"] = {k: len(v) for k, v in pools.items()}

    # --- windows
    w = cfg["window"]
    windows = {}
    for split, n in (("train", cfg["sizes"]["train"]), ("dev", cfg["sizes"]["dev"]),
                     ("test_id", cfg["sizes"]["test_id"]), ("test_ood", cfg["sizes"]["test_ood"])):
        rng = random.Random(f"{seed}:windows:{split}")
        windows[split] = build_paired_windows(pools[split], specials[split], n, w["class_mix"], w["min_lines"],
                                              w["max_lines"], w["decoy_redaction_rate"], rng, split)
    stats["windows_per_split"] = {k: dict(Counter(x.verdict for x in v), total=len(v)) for k, v in windows.items()}

    # --- leakage checks: no line text shared between train and any eval split
    def texts(ws):
        return {x for wd in ws for x in wd.lines}
    tr = texts(windows["train"])
    stats["line_overlap_with_train"] = {k: len(texts(v) & tr) for k, v in windows.items() if k != "train"}

    # --- gate
    probes = fit_format_probes([x.lines for x in windows["train"]], [x.verdict for x in windows["train"]])
    rules = {**RULES, **probes}
    gate = {}
    for split, ws in windows.items():
        gate[split] = score_with(rules, [x.lines for x in ws], [x.verdict for x in ws])
    thr = cfg["gate"]["max_rule_macro_f1"]
    failed = {s: {k: v for k, v in g.items() if v > thr} for s, g in gate.items() if s != "train"}
    failed = {s: g for s, g in failed.items() if g}

    # --- write
    files = {}
    for split, ws in windows.items():
        p = out / f"{split}.jsonl"
        with p.open("w") as f:
            for x in ws:
                f.write(json.dumps({
                    "window_id": x.window_id, "split": split, "family": x.source, "verdict": x.verdict,
                    "evidence_lines": x.evidence_lines, "lines": x.lines,
                    "messages": build_messages(x.lines, version="v1"), "target": target_json(x),
                    "special_line_id": x.malicious_line_id, "benign_line_ids": x.benign_line_ids,
                    "synthetic": True,
                }, ensure_ascii=False) + "\n")
        files[p.name] = {"sha256": sha256(p), "rows": len(ws)}
    raw_manifest = json.loads((ROOT / "data/raw/manifest.json").read_text())
    manifest = {"config": cfg, "config_sha256": hashlib.sha256(Path(a.config).read_bytes()).hexdigest(),
                "source": {"repo": raw_manifest["repo"], "revision": raw_manifest["revision"]},
                "stats": stats, "gate": gate, "gate_failed": failed, "files": files}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, default=str))
    print(json.dumps({"stats": stats, "gate": gate, "failed": failed}, indent=1, default=str))
    if failed:
        sys.exit("GATE FAILED: " + json.dumps(failed))


if __name__ == "__main__":
    main()
