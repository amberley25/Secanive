# Experiment log

Every run: date, git commit, config hash, data manifest hash, command, outcome.

| Date (UTC) | Commit | Stage | Command | Outcome |
| --- | --- | --- | --- | --- |
| 2026-12-14 | (pre-repo) | unit tests | `pytest` | 27 passed, 1 skipped (no frozen test sets yet); fixtures only, no real data |
| 2026-12-15 | 64c7da4+ | download | `python scripts/00_download.py --revision 763ec1e...` | 4 parquet files, sha256 in data/raw/manifest.json |
| 2026-12-15 | 64c7da4+ | build splits | `python scripts/02_build_splits.py` | train 2000 / dev 234 / test_id 642 / test_ood 800; gate passed (max 0.37); rebuild byte-identical |
| 2026-12-15 | 64c7da4+ | unit tests | `pytest` | 33 passed (incl. gate on frozen test_id and test_ood) |
| 2026-12-16 15:29 | 613b641 | Adaption upload | `quote_adaptive_data.py` (project files) | train.jsonl only -> dataset 3f56672c (2,000 rows); 0 credits |
| 2026-12-16 15:30 | 613b641 | Adaption quote | `adapt(estimate=True)`, rephrase/dedup/reasoning off, Blueprint v1 | 20 credits, ~35 min |
| 2026-12-16 15:34 | 613b641 | Adaptive Data run (approved by Amber, cap 20 credits) | `run_adapt.py` (re-quotes, aborts above cap) | output dataset 4246475e; running |
| 2026-12-16 | branch t0qjv9 | unit tests | `pytest` | 38 passed (adds metrics tests) |
| 2026-12-16 | branch t0qjv9 | smoke: eval harness on CPU, Qwen3.5-0.8B, 3 dev windows | `scripts/05_evaluate.py --limit 3` | runs end to end; base model ignores the output schema (prompt does not spell out the JSON keys) |
| 2026-12-16 | branch t0qjv9 | smoke: fallback LoRA trainer on CPU, 4 rows | `scripts/06_train_lora.py --smoke` | adapter saved and loads in the harness |
| 2026-12-16 16:01 | branch t0qjv9 | Adaptive Data run 1 finished | download jsonl -> `data/refined/adaption_train_v1_raw.jsonl` | 20 credits (1,250 -> 1,230); strict gate accepts 1/2,000; 273/2,000 after "L3"->3 normalisation (diagnostic only); 38% verdicts changed. See `data/refined/VALIDATION_REPORT.md` |
| 2026-12-16 | branch t0qjv9 | prompt v2 + arm B file | `scripts/03_build_arm_training.py` | 2,000 rows, prompt v2, frozen sha unchanged; 41 tests pass |
| 2026-12-16 | branch t0qjv9 | smoke: arm A with v2 prompt, CPU, Qwen3.5-0.8B, 6 dev windows | `scripts/05_evaluate.py --limit 6` | 5/6 valid JSON (v1: 0/3). Smoke only, not a result |
| 2026-12-15 | website | tests | `pytest` + `npm test` | 51 Python passed (33 existing + 18 API), 7 frontend passed; no training run |
| 2026-12-16 18:33 UTC | Arm B run 3 failed at the first backward pass: flash-linear-attention's Triton backward kernel needs 69,640 B shared memory, T4 limit 65,536. Run 4: train with transformers' PyTorch gated-delta fallback (fla uninstalled), reinstall fla for evaluation so A and B use the same inference kernels. Parallel 20-step speed test in private notebook sentinelai-diag. |
| 2026-12-17 02:50 IST | Arm B run 5 complete (Kaggle T4): 250 steps in 4,910 s, loss < 0.001 by step ~40; eval dev/test_id/test_ood | outputs pulled via dump notebook -> results/kaggle/B | test_id macro-F1 89.1, test_ood 38.6; B detects 0 malicious windows from families absent in training (azure_contributor_grant 0/76, OOD 1/320). See docs/results.md |
