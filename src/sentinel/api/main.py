"""FastAPI application. Run: uvicorn sentinel.api.main:app --reload --port 8000"""
from __future__ import annotations

from collections import Counter
from functools import lru_cache
from typing import Literal

from sentinel.schema import PROMPT_VERSION, build_messages
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from sentinel.eval.parse import parse_output

from . import analyzer
from .dataset import DATASET_ID, SPLITS, DatasetService
from .db import AnalysisStore
from .indicators import extract, redactions
from .inference import LiveModel, ModelUnavailable, model_window_result
from .predictions import family_breakdown, Predictions
from .registry import Registry
from .settings import load_settings
from .supabase_store import SupabaseError, SupabaseStore
from .taxonomy import FAMILIES, family_meta, source_of

ALLOWED_EXT = {".log", ".txt", ".jsonl", ".json", ".csv"}
VerdictT = Literal["benign", "malicious", "insufficient_evidence"]

settings = load_settings()
app = FastAPI(title="SentinelAI API", version="0.1.0",
              description="Evidence-aware security log triage: labelled demo analyzer, recorded model answers, optional live model.")
app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["GET", "POST", "DELETE"],
                   allow_headers=["*"])

ds = DatasetService(settings)
preds = Predictions(settings.results_dir, ds)
live = LiveModel()


@app.on_event("startup")
def _warm_cache() -> None:
    """Pre-compute the slow demo-rule sweep in the background so the Dataset page opens fast."""
    import threading
    threading.Thread(target=lambda: _rule_sweep(), daemon=True).start()
    threading.Thread(target=_warm_results, daemon=True).start()
    live.load_async()


def _warm_results() -> None:
    """Re-score recorded predictions and bootstrap CIs once at startup (about 20 s per split pair)."""
    try:
        preds.available()
        for sp in ("dev", "test_id", "test_ood"):
            preds.comparison(sp)
    except Exception:  # noqa: BLE001 - a bad results file must not stop the server; endpoints report it
        pass
reg = Registry(settings)
local_store = AnalysisStore(settings.db_path)
local_store.kind = "sqlite"  # type: ignore[attr-defined]


class NoHistoryStore:
    """Public demo, visitor not signed in: nothing is stored and no shared history is shown."""
    kind = "none"
    def counts(self) -> dict: return {}
    def list(self, limit: int = 50, verdict=None) -> list: return []
    def get(self, aid: str): return None
    def delete(self, aid: str) -> bool: return False


no_history = NoHistoryStore()


def get_store(authorization: str | None = Header(None)):
    """Signed-in Supabase user -> their Supabase history (RLS). Otherwise the local SQLite store."""
    if authorization and authorization.lower().startswith("bearer "):
        if not (settings.supabase_url and settings.supabase_publishable_key):
            raise HTTPException(400, "Supabase is not configured on this server")
        return SupabaseStore(settings.supabase_url, settings.supabase_publishable_key, authorization[7:].strip())
    return no_history if settings.public_demo else local_store


def _sb(fn):
    try:
        return fn()
    except SupabaseError as e:
        raise HTTPException(e.status, str(e)) from None


def _ds(dataset_id: str) -> DatasetService:
    if dataset_id != DATASET_ID:
        raise HTTPException(404, f"unknown dataset {dataset_id!r}")
    return ds


# ------------------------------------------------------------------ status
@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "frozen_data": (settings.frozen_dir / "manifest.json").exists()}


@app.get("/api/status")
def status() -> dict:
    """Capability matrix: what is implemented, what is demo, what is pending."""
    ev = evaluation()
    return {
        "analyzer": {"mode": "model" if live.state == "ready" else "demo", "id": analyzer.ANALYZER_ID,
                     "model_available": live.state == "ready"},
        "live_model": live.info(),
        "recorded_predictions": [{"arm": a["arm"], "split": a["split"]} for a in preds.available()],
        "training_enabled": False,
        "database": {"local": "sqlite", "supabase_configured": bool(settings.supabase_url and settings.supabase_publishable_key)},
        "capabilities": [
            {"id": "dataset_metadata", "name": "Dataset metadata, manifest and integrity check", "state": "implemented"},
            {"id": "dataset_browser", "name": "Window search and evidence explorer", "state": "implemented"},
            {"id": "analysis_history", "name": "Analysis history (local database)", "state": "implemented"},
            {"id": "analyzer", "name": "Log analysis (demo rules)", "state": "demo"},
            {"id": "live_model", "name": "Live model inference (needs SENTINEL_MODEL on the server)", "state": "implemented" if live.state == "ready" else "pending"},
            {"id": "recorded", "name": "Recorded model outputs on test windows",
             "state": "implemented" if preds.available() else "pending"},
            {"id": "threat_intel", "name": "Threat intelligence from dataset templates", "state": "implemented"},
            {"id": "models", "name": "Model laboratory", "state": "implemented" if ev["has_results"] else "pending"},
            {"id": "training", "name": "Training runs (outside the app, on Kaggle; recorded in the registry)",
             "state": "implemented" if ev["has_results"] else "pending"},
            {"id": "evaluation", "name": "Evaluation scores", "state": "implemented" if ev["has_results"] else "pending"},
            {"id": "auth", "name": "User accounts + cloud history (Supabase)",
             "state": "implemented" if settings.supabase_url and settings.supabase_publishable_key else "pending"},
        ],
    }


@app.get("/api/config")
def config() -> dict:
    """Public runtime config for the browser. Only client-safe values (publishable key)."""
    sb = None
    if settings.supabase_url and settings.supabase_publishable_key:
        sb = {"url": settings.supabase_url, "publishable_key": settings.supabase_publishable_key}
    return {"supabase": sb, "public_demo": settings.public_demo}


# ------------------------------------------------------------------ overview
@app.get("/api/overview")
def overview(store=Depends(get_store)) -> dict:
    summ = ds.summary()
    dist = ds.distributions()
    exps = reg.experiments()["experiments"]
    return {
        "dataset": {"id": summ["id"], "windows": summ["totals"]["windows"], "lines": summ["totals"]["lines"],
                    "verdicts": summ["totals"]["verdicts"], "splits": [{"split": s["split"], "windows": s["windows"]}
                                                                      for s in summ["splits"]],
                    "families": len(dist["families"]), "sources": len(dist["sources_all_lines"])},
        "threat_distribution": _category_counts(dist),
        "analyses": {"counts": _sb(store.counts), "recent": _sb(lambda: store.list(limit=8)), "store": store.kind},
        "evaluation": evaluation(),
        "models": [{"id": m["id"], "arm": m["arm"], "name": m["name"], "status": m["status"],
                    "macro_f1": {sp: r["macro_f1"] for sp, r in m.get("results", {}).items() if r["complete"] and sp != "dev"}}
                   for m in models()["models"]],
        "experiments": exps[-6:],
        "history": ds.history()[:5],
    }


def _category_counts(dist: dict) -> list[dict]:
    c: Counter = Counter()
    for f in dist["families"]:
        c[f["category"]] += f["malicious"] + f["insufficient_evidence"]
    return [{"category": k, "windows": v} for k, v in c.most_common()]


# ------------------------------------------------------------------ datasets
@app.get("/api/datasets")
def datasets() -> list[dict]:
    s = ds.summary()
    return [{"id": s["id"], "name": s["name"], "upstream": s["upstream"], "version": s["version"], "totals": s["totals"]}]


@app.get("/api/datasets/{dataset_id}")
def dataset(dataset_id: str) -> dict:
    return _ds(dataset_id).summary()


@app.get("/api/datasets/{dataset_id}/distributions")
def distributions(dataset_id: str, split: str | None = Query(None)) -> dict:
    if split and split not in SPLITS:
        raise HTTPException(422, f"split must be one of {SPLITS}")
    return _ds(dataset_id).distributions(split)


@app.get("/api/datasets/{dataset_id}/windows")
def windows(dataset_id: str, split: str | None = None, verdict: VerdictT | None = None, family: str | None = None,
            source: str | None = None, q: str | None = Query(None, max_length=200),
            page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)) -> dict:
    if split and split not in SPLITS:
        raise HTTPException(422, f"split must be one of {SPLITS}")
    return _ds(dataset_id).search(split, verdict, family, source, q, page, page_size)


@app.get("/api/datasets/{dataset_id}/windows/{window_id}")
def window(dataset_id: str, window_id: str) -> dict:
    w = _ds(dataset_id).window(window_id)
    if not w:
        raise HTTPException(404, "window not found")
    gold, errors = parse_output(w["target"], len(w["lines"]), w["lines"])
    demo = analyzer.analyze_window(w["lines"])
    return {
        "window_id": w["window_id"], "split": w["split"], "family": family_meta(w["family"]),
        "verdict": w["verdict"], "evidence_lines": w["evidence_lines"], "synthetic": w.get("synthetic", True),
        "lines": [{"n": i, "text": x, "source": source_of(x), "indicators": extract(x), "redactions": redactions(x),
                   "is_evidence": i in w["evidence_lines"]} for i, x in enumerate(w["lines"], start=1)],
        "gold": gold.to_dict() if gold else None, "gold_contract_errors": errors,
        "prompt": build_messages(w["lines"]),          # what arms A and B were actually given (prompt v2)
        "prompt_version": PROMPT_VERSION,
        "model_predictions": preds.for_window(w),
        "demo_analysis": {"verdict": demo["output"]["verdict"], "agrees_with_label": demo["output"]["verdict"] == w["verdict"],
                          "rules_fired": demo["rules_fired"]},
        "trace": {"special_line_id": w.get("special_line_id"), "benign_line_ids": w.get("benign_line_ids", []),
                  "file": f"data/frozen/{w['split']}.jsonl", "manifest": "data/frozen/manifest.json"},
    }


@app.get("/api/datasets/{dataset_id}/storage")
def storage(dataset_id: str) -> dict:
    return _ds(dataset_id).storage()


@app.get("/api/datasets/{dataset_id}/manifest")
def manifest(dataset_id: str) -> dict:
    m = _ds(dataset_id).manifest()
    if m is None:
        raise HTTPException(404, "manifest not found")
    return m


@app.post("/api/datasets/{dataset_id}/verify")
def verify(dataset_id: str) -> dict:
    return _ds(dataset_id).verify()


@app.get("/api/datasets/{dataset_id}/audit")
def audit(dataset_id: str) -> dict:
    out = _ds(dataset_id).audit()
    out["rule_sweep"] = _rule_sweep()
    return out


@lru_cache(maxsize=1)
def _rule_sweep() -> dict:
    """Run the demo rules over every frozen window; disagreements are data-quality leads, not errors."""
    dis = []
    n = 0
    for w in ds.all_windows():
        n += 1
        r = analyzer.analyze_window(w["lines"])
        if r["output"]["verdict"] != w["verdict"]:
            dis.append({"window_id": w["window_id"], "label": w["verdict"], "demo": r["output"]["verdict"],
                        "rules": [f.get("title") or f.get("rule") for f in r["rules_fired"]],
                        "lines": [w["lines"][f["line"] - 1][:220] for f in r["rules_fired"]]})
    return {"windows": n, "disagreements": dis,
            "note": "The dataset rules built the labels, so agreement is expected. Disagreements come from the "
                    "generic heuristics firing on Astraea lines labelled benign (e.g. 'curl ... | bash' in a "
                    "kubectl exec, an authorised red-team Mimikatz run)."}


@app.get("/api/datasets/{dataset_id}/history")
def history(dataset_id: str) -> list[dict]:
    return _ds(dataset_id).history()


# ------------------------------------------------------------------ analysis
def _uuid(aid: str) -> None:
    import uuid
    try:
        uuid.UUID(aid)
    except ValueError:
        raise HTTPException(404, "analysis not found") from None


class AnalyzeIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=200_000)
    analyzer: Literal["demo", "model"] = "demo"


def _run(lines: list[str], kind: str, filename: str | None, store, use_model: bool = False) -> dict:
    lines = [x for x in (y.rstrip("\r") for y in lines) if x.strip()]
    if not lines:
        raise HTTPException(422, "no non-empty log lines found")
    if len(lines) > settings.max_upload_lines:
        raise HTTPException(413, f"too many lines ({len(lines)}); the demo accepts at most {settings.max_upload_lines}")
    too_long = [i for i, x in enumerate(lines, 1) if len(x) > 4000]
    if too_long:
        raise HTTPException(422, f"line {too_long[0]} is longer than 4000 characters")
    chunks = analyzer.split_windows(lines)
    if use_model:
        if live.state != "ready":
            raise HTTPException(503, f"The model is not available ({live.state.replace('_', ' ')}). "
                                     "Use the demo analyzer, which is labelled as such.")
        if len(chunks) > 4:
            raise HTTPException(413, "live model analysis accepts at most 32 lines (4 windows) per request")
        wins = []
        for w in chunks:
            try:
                raw, secs = live.generate(w)
            except TimeoutError as e:
                raise HTTPException(504, str(e)) from None
            except ModelUnavailable as e:
                raise HTTPException(503, str(e)) from None
            wins.append(model_window_result(w, raw, secs, live))
        aid, mode = f"model-{live.arm}", "model"
    else:
        wins = [analyzer.analyze_window(w) for w in chunks]
        aid, mode = analyzer.ANALYZER_ID, "demo"
    order = {"malicious": 2, "insufficient_evidence": 1, "benign": 0}
    valid = [w["output"]["verdict"] for w in wins if w["output"]]
    verdict = max(valid, key=order.__getitem__) if valid else None
    meta = {"created_at": None, "input_kind": kind, "filename": filename, "n_lines": len(lines),
            "n_windows": len(wins), "analyzer": aid, "mode": mode}
    if verdict is None:  # no valid answer at all: return it, but store no verdict we do not have
        return {**meta, "id": None, "verdict": None, "windows": wins, "store": None, "saved": False}
    if store.kind == "none":  # public demo, not signed in: answer, but keep nothing
        return {**meta, "id": None, "verdict": verdict, "windows": wins, "store": None, "saved": False}
    row = _sb(lambda: store.add(input_kind=kind, filename=filename, n_lines=len(lines), windows=wins,
                                verdict=verdict, analyzer=aid, mode=mode))
    return {**row, "windows": wins, "store": store.kind, "saved": True}


@app.post("/api/analyze")
def analyze(body: AnalyzeIn, store=Depends(get_store)) -> dict:
    return _run(body.text.split("\n"), "paste", None, store, body.analyzer == "model")


@app.post("/api/analyze/upload")
async def analyze_upload(file: UploadFile = File(...), analyzer_kind: str = Form("demo", alias="analyzer"),
                         store=Depends(get_store)) -> dict:
    name = file.filename or "upload"
    ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_EXT:
        raise HTTPException(415, f"unsupported file type {ext or '(none)'}; allowed: {', '.join(sorted(ALLOWED_EXT))}")
    raw = await file.read(settings.max_upload_bytes + 1)
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(413, f"file larger than {settings.max_upload_bytes // 1000} KB")
    if b"\x00" in raw[:4096]:
        raise HTTPException(415, "file looks binary")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(415, "file is not UTF-8 text") from None
    lines = text.split("\n")
    if ext == ".jsonl":
        import json
        out = []
        for i, x in enumerate(lines, 1):
            if not x.strip():
                continue
            try:
                obj = json.loads(x)
            except json.JSONDecodeError:
                raise HTTPException(422, f"line {i} is not valid JSON") from None
            out.append(obj.get("text") or obj.get("message") or json.dumps(obj) if isinstance(obj, dict) else str(obj))
        lines = out
    return _run(lines, "upload", name, store, analyzer_kind == "model")


@app.get("/api/analyses")
def analyses(limit: int = Query(50, ge=1, le=200), verdict: VerdictT | None = None, store=Depends(get_store)) -> list[dict]:
    return _sb(lambda: store.list(limit, verdict))


@app.get("/api/analyses/{aid}")
def analysis(aid: str, store=Depends(get_store)) -> dict:
    _uuid(aid)
    a = _sb(lambda: store.get(aid))
    if not a:
        raise HTTPException(404, "analysis not found")
    return a


@app.delete("/api/analyses/{aid}")
def delete_analysis(aid: str, store=Depends(get_store)) -> dict:
    _uuid(aid)
    if not _sb(lambda: store.delete(aid)):
        raise HTTPException(404, "analysis not found")
    return {"deleted": aid}


@app.get("/api/samples")
def samples() -> list[dict]:
    """One example window per verdict from the dev split, for the analyzer's 'try a sample' buttons."""
    out, seen = [], set()
    for w in ds.windows("dev") + ds.windows("test_ood"):
        key = (w["verdict"], w["split"])
        if key in seen:
            continue
        seen.add(key)
        out.append({"label": f"{w['verdict'].replace('_', ' ')} ({w['split']})", "window_id": w["window_id"],
                    "verdict": w["verdict"], "text": "\n".join(w["lines"])})
    return out


# ------------------------------------------------------------------ threat intel
@app.get("/api/threats")
def threats(split: str | None = None) -> dict:
    if split and split not in SPLITS:
        raise HTTPException(422, f"split must be one of {SPLITS}")
    dist = ds.distributions(split)
    summaries = []
    for f in dist["families"]:
        ex = next((w for w in (ds.windows(split) if split else ds.all_windows())
                   if w["family"] == f["id"] and w["verdict"] == "malicious"), None)
        exr = next((w for w in (ds.windows(split) if split else ds.all_windows())
                    if w["family"] == f["id"] and w["verdict"] == "insufficient_evidence"), None)
        splits_present = sorted({w["split"] for w in ds.all_windows() if w["family"] == f["id"]})
        summaries.append({
            **f, "splits": splits_present,
            "example_evidence": ex["lines"][ex["evidence_lines"][0] - 1] if ex else None,
            "example_window": ex["window_id"] if ex else None,
            "example_redacted": exr["lines"][exr["evidence_lines"][0] - 1] if exr else None,
            "summary": (f"{f['malicious']} malicious, {f['insufficient_evidence']} insufficient-evidence and "
                        f"{f['benign']} benign-twin windows. Decisive signal: {f.get('decisive')}. When those fields "
                        "are not collected the correct answer is insufficient_evidence."),
        })
    return {"split": split or "all", "categories": _category_counts(dist), "families": summaries,
            "timeline": dist["timeline"], "sources": dist["sources_evidence_lines"],
            "note": "Derived from synthetic, re-dated dataset windows. Timelines reflect dataset construction, not real incidents.",
            "mapping_note": "ATT&CK technique mapping is SentinelAI's own reading of each template.",
            "families_known": len(FAMILIES)}


# ------------------------------------------------------------------ models / experiments / eval
@app.get("/api/models")
def models() -> dict:
    """Registry metadata plus measured scores, attached only from recorded predictions re-scored here."""
    out = reg.models()
    avail = preds.available()
    for m in out.get("models", []):
        res = {a["split"]: {k: (a["metrics"] or {}).get(k) for k in
                            ("n", "macro_f1", "evidence_accuracy", "valid_json_rate", "invalid_outputs",
                             "insufficient_recall", "confident_wrong_on_insufficient")}
               | {"complete": a["coverage"]["complete"]}
               for a in avail if a["arm"] == m["arm"]}
        m["results"] = res
        if any(sp in res and res[sp]["complete"] for sp in ("test_id", "test_ood")):
            m["status"] = "evaluated"
    out["live_model"] = live.info()
    return out


@app.get("/api/experiments")
def experiments() -> dict:
    return reg.experiments()


@app.post("/api/experiments/{exp_id}/start")
def start_experiment(exp_id: str) -> dict:
    raise HTTPException(403, "Training and refinement cannot be started from the website (disabled by project policy).")


@app.get("/api/evaluation")
def evaluation() -> dict:
    out = reg.evaluation(preds.available())
    out["comparisons"] = {sp: c for sp in ("dev", "test_id", "test_ood") if (c := preds.comparison(sp))}
    out["by_family"] = {sp: family_breakdown(preds, sp) for sp in ("test_id", "test_ood") if preds.arms_for(sp)}
    return out


# ------------------------------------------------------------------ recorded model predictions
@app.get("/api/results")
def results() -> list[dict]:
    return preds.available()


@app.get("/api/results/windows")
def result_windows(split: str = "test_id", arm: str | None = None,
                   outcome: Literal["correct", "wrong", "invalid", "disagree"] | None = None,
                   gold: VerdictT | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)) -> dict:
    if split not in SPLITS:
        raise HTTPException(422, f"split must be one of {SPLITS}")
    return preds.browse(split, arm, outcome, gold, page, page_size)


# ------------------------------------------------------------------ search
@app.get("/api/search")
def search(q: str = Query(..., min_length=1, max_length=200)) -> dict:
    ql = q.lower()
    fams = [family_meta(f) for f in FAMILIES if ql in f or ql in FAMILIES[f]["title"].lower()
            or ql in (FAMILIES[f]["technique"] or "").lower() or ql in FAMILIES[f]["category"].lower()]
    mods = [m for m in reg.models()["models"] if ql in m["name"].lower() or ql in m["id"]]
    exps = [e for e in reg.experiments()["experiments"] if ql in e["name"].lower() or ql in e["id"]]
    wins = ds.search(None, None, None, None, q, 1, 8)
    return {"families": fams[:8], "models": mods, "experiments": exps, "windows": wins}


# ------------------------------------------------------------------ built web app (optional)
# If web/dist exists (npm run build), serve it from the API so the whole site runs from one
# Python process on http://localhost:8000. Unknown non-API paths fall back to index.html so
# client-side routes such as /datasets work on reload.
_DIST = (settings.repo_root / "web" / "dist").resolve()


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    if path.startswith("api/") or path == "api":
        raise HTTPException(404, "not found")
    index = _DIST / "index.html"
    if not index.exists():
        raise HTTPException(404, "web app not built: run `npm run build` in web/, or use the Vite dev server on :5173")
    target = (_DIST / path).resolve()
    if path and target.is_file() and target.is_relative_to(_DIST):
        return FileResponse(target)
    return FileResponse(index)
