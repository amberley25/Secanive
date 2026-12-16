# Execution status

Last updated: Thu 17 Dec 2026, 00:20 IST (18:50 UTC). Deadline: Thu 17 Dec 2026, 23:59 IST (about 23.5 h left).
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
| Notebook B `amberleya/sentinelai-arm-b-train-eval` (private) | Run 3 failed at the first training step (fast linear-attention kernel needs 69,640 B shared memory, T4 has 65,536). Version 5 running since 00:10 IST: PyTorch fallback kernel for training, adapter checkpoint after each epoch (epoch 1 is the fallback if time runs out), evaluation with the same kernels as arm A. Kaggle releases logs only at the end, so progress is not visible from here. The 2-GPU-session limit blocked a parallel speed test |
| Arm A baseline frozen | `results/baseline_A/` copy + SHA256SUMS (commit 2177656) |
| Failure diagnostics | `scripts/08_diagnose.py` -> `results/diagnostics.md`: arm A failures are mostly instruction following (benign citing evidence 55%, truncation 10% on test_id) and judgement (217/240 malicious called benign) |
| Results | Arm A only: `results/RESULTS.md`, `results/summary.json` |

## Application

Recorded predictions plus labelled demo; live model only if SENTINEL_MODEL is set on the server; no hosted endpoint. Built on PR #1 (`claude/project-thread-osuclj`), which re-scores every recorded generation against `data/frozen` itself.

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

1. Pull notebook A and B outputs when they finish; run `scripts/07_report.py`.
2. Write README, methodology, model card from real results.
3. Security/secret scan and full test run.
