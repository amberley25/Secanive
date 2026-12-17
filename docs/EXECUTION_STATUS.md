# Execution status

Last updated: Thu 17 Dec 2026, 03:05 IST (21:35 UTC). Deadline: Thu 17 Dec 2026, 23:59 IST (about 21 h left).
Branch: `claude/project-thread-t0qjv9`. Website work: PR #1 (`claude/project-thread-osuclj`), separate thread.

## Model experiment (A base Qwen3.5-2B vs B LoRA fine-tune)

| Item | Status |
| --- | --- |
| Prompt v2 (explicit JSON contract) for both arms | Done, tested (`docs/prompt_versions.md`) |
| Evaluation harness `scripts/05_evaluate.py` | Done; smoke-tested on CPU |
| Metrics `src/sentinel/eval/metrics.py`, report `scripts/07_report.py` | Done; tests pass; sanity check: gold answers score 100% |
| LoRA trainer `scripts/06_train_lora.py` | Done; smoke-tested on CPU |
| Kaggle bundle (private dataset `amberleya/sentinelai-eval-bundle`) | Uploaded |
| Model mirror (private dataset `amberleya/qwen3-5-2b-hf-mirror`, HF rev 15852e8c) | Uploaded, mounts in notebooks |
| GPU | 2 x T4 confirmed after phone verification (diagnostic notebook) |
| Notebook A `amberleya/sentinelai-arm-a-eval` (private) | **Complete.** dev, test_id, test_ood predictions in `results/kaggle/A/` (pulled via a private dump notebook because kaggleusercontent.com is blocked from the container). test_id macro-F1 14.9 [12.0, 18.1], valid JSON 33.3% |
| Notebook B `amberleya/sentinelai-arm-b-train-eval` (private) | **Complete** (run 5). Trained 2 epochs (250 steps, 82 min on T4), evaluated dev/test_id/test_ood. Outputs, train logs and adapter config in `results/kaggle/B/`. Adapter weights (43.7 MB per checkpoint) stay in the Kaggle notebook output |
| Arm A baseline frozen | `results/baseline_A/` copy + SHA256SUMS (commit 2177656) |
| Failure diagnostics | `scripts/08_diagnose.py` -> `results/diagnostics.md`: arm A failures are mostly instruction following (benign citing evidence 55%, truncation 10% on test_id) and judgement (217/240 malicious called benign) |
| Results | A vs B: `results/RESULTS.md`, `results/summary.json`, interpretation `docs/results.md`. test_id macro-F1 14.9 -> 89.1; test_ood 11.1 -> 38.6; B misses every malicious window from attack families absent in training |

## Application

Arms A and B connected on PR #1 branch `claude/project-thread-osuclj` at 17954cd (merges 72889dd). The app re-scores every arm and split from raw generations: 0 values differ from `results/summary.json` (metrics, CIs, paired deltas). Evaluation page shows per-family detection with unseen families marked and B's 0/76 and 1/320 caveat. 78 Python and 8 web tests pass. Recorded predictions only; live model only if SENTINEL_MODEL is set; no hosted endpoint. PR #1 unmerged (needs Amber).

## Adaption

| Capability | Status |
| --- | --- |
| Adaptive Data | Run once (20 credits). Rejected: 1/2,000 rows passed validation. Documented in `docs/adaptive_data_experiment.md`. No further runs (Amber). |
| AutoScientist | Not run. No API price or estimate mode; price is shown only on the app's order summary. Recommended config recorded. Needs Amber's explicit approval before any run. |
| Visualize | Train-only profile uploaded as Adaption dataset `ec7d7ba2…` (`sentinel_train_profile.csv`, 2,000 rows, no credits). Screenshots must be taken by Amber in the app. |
| Credits | 1,230 remaining (20 used) |

## Blockers and required user actions

1. Visualize screenshots and AutoScientist price check (Amber, in the Adaption app): steps in project file `sentinelai/submission/actions_for_amber.md`.
2. Hugging Face token returns 401: fix before publishing (steps in the submission pack).
3. Approvals needed later: making the Kaggle notebook public, publishing the HF model, posting on LinkedIn.

## Next three actions

1. Demo walkthrough (app + results).
2. Write README, methodology, model card from real results.
3. Security/secret scan and full test run.
