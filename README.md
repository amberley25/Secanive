# SentinelAI

**Status: work in progress. No results yet.** This README is updated only from
committed results files.

Research question: does Adaption adaptive data refinement improve a compact
language model (Qwen3.5-0.8B) at classifying security log windows, citing the
lines that support its verdict, and recognising insufficient evidence, once
known dataset shortcuts are removed and training size is matched?

Entry for the Adaption Adaptive Intelligence Challenge 2026.

## Data disclosure

All training and test data is **synthetic**, derived from the Astraea Unified
Threat Dataset (Apache-2.0) after a shortcut audit and canonicalisation.
No claim is made about performance on real-world SOC telemetry.

## Layout

- `src/sentinel/data` – canonicalisation, leakage-safe splits, window construction, targets
- `src/sentinel/refine` – Adaption client, verification gate, contamination check
- `src/sentinel/eval` – parsing, metrics, shortcut rule baselines, statistics
- `tests/` – leakage, shortcut-gate, schema and construction tests
- `configs/` – every setting and seed

## Reproduce

```bash
pip install -r requirements.txt
pytest
```

Pipeline: `python scripts/00_download.py` (pinned Astraea revision) then `python scripts/02_build_splits.py` (audit-driven canonicalisation, twins, frozen splits, shortcut gate). See `docs/data_audit.md`.

## Website

A full web app (dataset management, evidence explorer, demo analyzer, model lab, experiments,
evaluation) lives in `web/` (React) and `src/sentinel/api/` (FastAPI). Run `scripts/dev.sh` and open
http://localhost:5173. See `docs/website.md`.

## Secrets

Credentials are read from environment variables only (see `.env.example`).
Never commit `.env`.
