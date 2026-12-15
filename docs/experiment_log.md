# Experiment log

Every run: date, git commit, config hash, data manifest hash, command, outcome.

| Date (UTC) | Commit | Stage | Command | Outcome |
| --- | --- | --- | --- | --- |
| 2026-12-14 | (pre-repo) | unit tests | `pytest` | 27 passed, 1 skipped (no frozen test sets yet); fixtures only, no real data |
| 2026-12-15 | 64c7da4+ | download | `python scripts/00_download.py --revision 763ec1e...` | 4 parquet files, sha256 in data/raw/manifest.json |
| 2026-12-15 | 64c7da4+ | build splits | `python scripts/02_build_splits.py` | train 2000 / dev 234 / test_id 642 / test_ood 800; gate passed (max 0.37); rebuild byte-identical |
| 2026-12-15 | 64c7da4+ | unit tests | `pytest` | 33 passed (incl. gate on frozen test_id and test_ood) |
| 2026-12-15 | website | tests | `pytest` + `npm test` | 51 Python passed (33 existing + 18 API), 7 frontend passed; no training run |
