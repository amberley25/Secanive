"""Dataset metadata service: reads data/frozen read-only and git metadata.

Every number shown on the Dataset page comes from here, computed from the
committed files at request time (cached per file mtime). Nothing writes.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

from .indicators import REDACTION
from .settings import Settings
from .taxonomy import SOURCE_NAMES, family_meta, source_of

SPLITS = ("train", "dev", "test_id", "test_ood")
VERDICTS = ("benign", "malicious", "insufficient_evidence")
DATASET_ID = "astraea-sentinel-v1"
_TS = re.compile(r"(20\d\d)-(\d\d)-\d\d")

SPLIT_INFO = {
    "train": {"role": "Training", "domain": "in-domain sources", "desc": "Used for SFT (arms B and C)."},
    "dev": {"role": "Development", "domain": "in-domain sources, unseen templates", "desc": "Model selection only."},
    "test_id": {"role": "Test (known sources)", "domain": "seen log sources, unseen templates",
                "desc": "Templates never seen in training, from log sources that are."},
    "test_ood": {"role": "Test (unseen sources)", "domain": "EDR + Kubernetes held out",
                 "desc": "Whole log sources (EDR, Kubernetes) absent from training."},
}


def _git(root: Path, *args: str) -> str | None:
    try:
        return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, timeout=5,
                              check=True).stdout.strip()
    except Exception:  # noqa: BLE001 - git missing or not a repo: metadata simply unavailable
        return None


def _sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class DatasetService:
    def __init__(self, settings: Settings):
        self.s = settings

    # ---------- raw loading (cached on mtime) ----------
    def _path(self, split: str) -> Path:
        return self.s.frozen_dir / f"{split}.jsonl"

    def windows(self, split: str) -> list[dict]:
        p = self._path(split)
        if not p.exists():
            return []
        return _load_jsonl(str(p), p.stat().st_mtime_ns)

    def all_windows(self) -> list[dict]:
        return [w for sp in SPLITS for w in self.windows(sp)]

    def manifest(self) -> dict | None:
        p = self.s.frozen_dir / "manifest.json"
        return json.loads(p.read_text()) if p.exists() else None

    # ---------- summaries ----------
    def summary(self) -> dict:
        m = self.manifest() or {}
        splits = []
        for sp in SPLITS:
            ws = self.windows(sp)
            vc = Counter(w["verdict"] for w in ws)
            splits.append({"split": sp, **SPLIT_INFO[sp], "windows": len(ws),
                           "lines": sum(len(w["lines"]) for w in ws),
                           "verdicts": {v: vc.get(v, 0) for v in VERDICTS},
                           "families": sorted({w["family"] for w in ws}),
                           "planned": (m.get("config", {}).get("sizes", {}) or {}).get(sp)})
        tot = Counter()
        for s in splits:
            tot.update(s["verdicts"])
        src = m.get("source", {})
        return {
            "id": DATASET_ID,
            "name": "SentinelAI evidence windows (derived from Astraea Unified Threat)",
            "upstream": {"name": "Astraea Unified Threat Dataset", "hf_id": src.get("repo"),
                         "revision": src.get("revision"),
                         "url": f"https://huggingface.co/datasets/{src.get('repo')}" if src.get("repo") else None,
                         "license": "Apache-2.0", "synthetic": True},
            "version": {"id": "v1-frozen", "config_sha256": m.get("config_sha256"),
                        "frozen_on": "2026-12-15", "commit": _git(self.s.repo_root, "log", "-1", "--format=%h",
                                                                  "--", "data/frozen")},
            "totals": {"windows": sum(s["windows"] for s in splits), "lines": sum(s["lines"] for s in splits),
                       "verdicts": {v: tot.get(v, 0) for v in VERDICTS}},
            "splits": splits,
            "pipeline_stats": m.get("stats", {}),
            "synthetic": True,
        }

    def distributions(self, split: str | None = None) -> dict:
        ws = self.windows(split) if split else self.all_windows()
        fam = Counter()
        fam_by_verdict: dict[str, Counter] = defaultdict(Counter)
        src_all, src_special = Counter(), Counter()
        lines_per_window = Counter()
        redaction_windows = Counter()
        months: dict[str, Counter] = defaultdict(Counter)
        for w in ws:
            lines_per_window[len(w["lines"])] += 1
            fam[w["family"]] += 1
            fam_by_verdict[w["family"]][w["verdict"]] += 1
            if any(REDACTION in x for x in w["lines"]):
                redaction_windows[w["verdict"]] += 1
            for i, x in enumerate(w["lines"], start=1):
                src_all[source_of(x)] += 1
            if w["verdict"] != "benign":
                ln = w["lines"][w["evidence_lines"][0] - 1]
                src_special[source_of(ln)] += 1
                m = _TS.search(ln)
                if m:
                    months[f"{m.group(1)}-{m.group(2)}"][w["verdict"]] += 1
        vc = Counter(w["verdict"] for w in ws)
        return {
            "split": split or "all",
            "windows": len(ws),
            "verdicts": [{"verdict": v, "count": vc.get(v, 0)} for v in VERDICTS],
            "families": [{**family_meta(f), "windows": n, **{v: fam_by_verdict[f].get(v, 0) for v in VERDICTS}}
                         for f, n in fam.most_common()],
            "sources_all_lines": [{"source": s, "lines": src_all.get(s, 0)} for s in SOURCE_NAMES if src_all.get(s)],
            "sources_evidence_lines": [{"source": s, "lines": n} for s, n in src_special.most_common()],
            "lines_per_window": [{"lines": k, "windows": lines_per_window[k]} for k in sorted(lines_per_window)],
            "redaction_windows": {v: redaction_windows.get(v, 0) for v in VERDICTS},
            "timeline": [{"month": k, **{v: months[k].get(v, 0) for v in VERDICTS}} for k in sorted(months)],
        }

    def search(self, split: str | None, verdict: str | None, family: str | None, source: str | None,
               q: str | None, page: int, page_size: int) -> dict:
        ws = self.windows(split) if split else self.all_windows()
        ql = (q or "").lower().strip()
        out = []
        for w in ws:
            if verdict and w["verdict"] != verdict:
                continue
            if family and w["family"] != family:
                continue
            if source and not any(source_of(x) == source for x in w["lines"]):
                continue
            if ql and ql not in w["window_id"].lower() and not any(ql in x.lower() for x in w["lines"]):
                continue
            out.append(w)
        total = len(out)
        start = (page - 1) * page_size
        return {"total": total, "page": page, "page_size": page_size,
                "items": [_brief(w) for w in out[start: start + page_size]]}

    def window(self, window_id: str) -> dict | None:
        split = window_id.rsplit("-", 1)[0]
        if split not in SPLITS:
            return None
        for w in self.windows(split):
            if w["window_id"] == window_id:
                return w
        return None

    # ---------- storage / integrity ----------
    def storage(self) -> dict:
        root = self.s.repo_root
        tracked = set((_git(root, "ls-files", "data", "models", "experiments", "results") or "").splitlines())
        branch = _git(root, "rev-parse", "--abbrev-ref", "HEAD")
        remote = _git(root, "config", "--get", "remote.origin.url") or ""
        remote = re.sub(r"https?://[^@/]*@", "https://", remote)  # never echo credentials in a remote URL
        remote = re.sub(r"^http://local_proxy@127\.0\.0\.1:\d+/git/", "https://github.com/", remote)
        m = self.manifest() or {}
        src = m.get("source", {})

        def entry(rel: str, kind: str, desc: str, external_url: str | None = None) -> dict:
            p = root / rel
            exists = p.exists()
            is_dir = p.is_dir()
            committed = rel in tracked or any(t.startswith(rel.rstrip("/") + "/") for t in tracked)
            if external_url:
                where = "external"
            elif committed:
                where = "git"
            elif exists:
                where = "local"
            else:
                where = "missing"
            size = None
            if exists and not is_dir:
                size = p.stat().st_size
            elif exists:
                size = sum(f.stat().st_size for f in p.rglob("*") if f.is_file())
            return {"path": rel, "kind": kind, "description": desc, "location": where, "exists_locally": exists,
                    "committed": committed, "bytes": size, "external_url": external_url}

        files = [
            entry("data/raw/", "raw",
                  "Astraea parquet files (train.parquet, val.parquet ...). Gitignored: never committed or uploaded. "
                  "Present only on a machine that ran scripts/00_download.py.",
                  None),
            {"path": f"hf://datasets/{src.get('repo')}@{(src.get('revision') or '')[:12]}", "kind": "raw",
             "description": "Upstream raw source (public, Apache-2.0), pinned revision. Canonical place to re-download raw data.",
             "location": "external", "exists_locally": False, "committed": False, "bytes": None,
             "external_url": f"https://huggingface.co/datasets/{src.get('repo')}/tree/{src.get('revision')}"},
        ]
        for sp in SPLITS:
            files.append(entry(f"data/frozen/{sp}.jsonl", "frozen", f"Frozen {SPLIT_INFO[sp]['role'].lower()} windows."))
        files.append(entry("data/frozen/manifest.json", "manifest", "Config, pipeline stats, shortcut-gate scores, sha256 per file."))
        files.append(entry("models/registry.json", "registry", "Model registry (metadata only; weights are never committed)."))
        files.append(entry("experiments/registry.json", "registry", "Experiment registry (metadata only)."))
        return {
            "repository": {"remote": remote or None, "branch": branch, "head": _git(root, "rev-parse", "--short", "HEAD"),
                           "frozen_commit": _git(root, "log", "-1", "--format=%h %cs %s", "--", "data/frozen")},
            "files": files,
            "rebuild": [
                {"step": "Install", "cmd": "pip install -r requirements.txt"},
                {"step": "Download raw (pinned)", "cmd": f"python scripts/00_download.py --revision {src.get('revision')}"},
                {"step": "Rebuild frozen splits", "cmd": "python scripts/02_build_splits.py"},
                {"step": "Verify (byte-identical + gate)", "cmd": "pytest"},
            ],
            "policy": "Raw data is never committed or uploaded by SentinelAI. Frozen splits are read-only in the app.",
        }

    def verify(self) -> dict:
        m = self.manifest() or {}
        out = []
        for name, meta in (m.get("files") or {}).items():
            p = self.s.frozen_dir / name
            if not p.exists():
                out.append({"file": name, "status": "missing", "expected": meta.get("sha256"), "actual": None})
                continue
            actual = _sha256(p)
            rows = sum(1 for _ in p.open())
            ok = actual == meta.get("sha256") and rows == meta.get("rows")
            out.append({"file": name, "status": "ok" if ok else "mismatch", "expected": meta.get("sha256"),
                        "actual": actual, "rows": rows, "expected_rows": meta.get("rows")})
        return {"all_ok": bool(out) and all(f["status"] == "ok" for f in out), "files": out}

    def audit(self) -> dict:
        m = self.manifest() or {}
        gate = m.get("gate", {})
        thr = (m.get("config", {}).get("gate") or {}).get("max_rule_macro_f1")
        rows = []
        for rule in sorted({r for sp in gate.values() for r in sp}):
            rows.append({"rule": rule, **{sp: gate.get(sp, {}).get(rule) for sp in SPLITS}})
        # leakage: line texts shared between train and each eval split
        train_lines = {x for w in self.windows("train") for x in w["lines"]}
        leak = {sp: sum(1 for w in self.windows(sp) for x in w["lines"] if x in train_lines) for sp in SPLITS[1:]}
        train_fams = {w["family"] for w in self.windows("train")}
        fam_overlap = {sp: sorted({w["family"] for w in self.windows(sp) if w["verdict"] != "benign"} & train_fams
                                  if sp == "test_ood" else []) for sp in SPLITS[1:]}
        return {
            "threshold": thr,
            "gated_splits": ["dev", "test_id", "test_ood"],
            "gate_failed": m.get("gate_failed", {}),
            "rules": rows,
            "leakage": {"shared_line_texts_with_train": leak,
                        "ood_families_seen_in_train": fam_overlap["test_ood"]},
            "findings_doc": "docs/data_audit.md",
        }

    def history(self) -> list[dict]:
        log = _git(self.s.repo_root, "log", "--format=%h|%cI|%s", "--", "data", "configs/data.yaml",
                   "scripts", "src/sentinel/data") or ""
        out = []
        for line in log.splitlines():
            h, d, msg = line.split("|", 2)
            out.append({"commit": h, "date": d, "message": msg})
        return out


@lru_cache(maxsize=16)
def _load_jsonl(path: str, _mtime: int) -> list[dict]:
    with open(path) as f:
        return [json.loads(x) for x in f if x.strip()]


def _brief(w: dict) -> dict:
    special = w["lines"][w["evidence_lines"][0] - 1] if w["evidence_lines"] else None
    return {"window_id": w["window_id"], "split": w["split"], "verdict": w["verdict"], "family": w["family"],
            "n_lines": len(w["lines"]), "evidence_lines": w["evidence_lines"],
            "preview": (special or w["lines"][0])[:180],
            "sources": sorted({source_of(x) for x in w["lines"]})}
