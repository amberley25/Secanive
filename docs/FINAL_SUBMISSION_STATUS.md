# Final submission status

Last updated: Thu 17 Dec 2026, 10:50 IST. Deadline: Thu 17 Dec 2026, 23:59 IST.
Experiment branch: `claude/project-thread-t0qjv9`. App: [PR #1](https://github.com/amberley25/SentinelAI/pull/1) (`claude/project-thread-osuclj`, unmerged). The website section is maintained by the website thread.

## Completed and verified

| Item | Evidence |
| --- | --- |
| Arm A and arm B results | `results/VERIFICATION.md`: every metric, per-class P/R/F1, confusion matrix and denominator recomputed with scikit-learn from raw generations; 0 failed checks. Kaggle notebook logs print the same values |
| Denominators | dev 234, test_id 642, test_ood 800; one prediction per window for both arms |
| Same conditions for A and B | run records: prompt v2 code identical in the Kaggle bundle, greedy, 384 tokens, fp16, T4, same transformers; base weights identical (sha256 of the mirror equals HF revision `15852e8c`) |
| Invalid output counted wrong | `src/sentinel/eval/metrics.py` (`score_one`); confirmed by the independent re-computation |
| Known vs unseen definitions | test_id = template signatures unseen in training, log sources seen; test_ood = EDR and Kubernetes sources absent from training (`docs/data_audit.md`) |
| Unseen attack family = family with no malicious window in train | B: 0/76 (`azure_contributor_grant`, test_id), 1/320 (test_ood); 164/164 on seen families |
| No test data in training or tuning | arm B file = the 2,000 train windows only; no decisive line id or text shared between train and any test split; recipe fixed before results; epoch-1 checkpoint not evaluated |
| Frozen data and arm A baseline unchanged | sha256 match manifest; `results/baseline_A/SHA256SUMS` all OK |
| Adaptive Data record | Adaption API: run output `4246475e…`, 20 credits; our gate accepted 1/2,000; Adaption's own grade C → A (documented) |
| AutoScientist not used | Adaption API `autoscientist.list()` = 0 runs (`docs/autoscientist_status.md`) |
| Tests and secrets | 42 Python tests pass on this branch; git history secret scan clean; no credentials in Kaggle code or logs |
| Docs | README, methodology, data audit, architecture, limitations, reproducibility, results, AD failure report, AutoScientist status, Visualize guide, demo script, model card |

## Completed but not independently verified

| Item | Note |
| --- | --- |
| App end to end | website thread reports 0 differences from `results/summary.json`, 78 Python + 8 web tests; not re-run by this thread |
| Kaggle notebook reproducibility for third parties | runs from private datasets; needs them public (or the HF download path) to be rerun by judges |

## In progress

| Item | Status |
| --- | --- |
| Hugging Face bundle | `/mnt/project-files/sentinelai/hf_model/`: model card, adapter config, training config, eval results, prompt ready; adapter weights being copied out of Kaggle (log export in 9 parts, sha256 checked at the end) |
| Website visual refinement | website thread |

## Blocked

| Item | Why | Way round |
| --- | --- | --- |
| Hugging Face upload by Claude | HF network secret returns 401; a fixed secret only reaches new threads | Amber uploads through the HF website (steps in the action guide) |
| Official submission form text | hackculture API not reachable from the container | Amber confirms the form fields |

## Requires Amber's approval

- Publishing the HF model (make public), making Kaggle notebooks and the bundle dataset public, posting LinkedIn, merging PR #1, submitting the entry.
- Any AutoScientist or other paid run (none planned).

## Requires Amber's manual action

See `/mnt/project-files/sentinelai/submission/actions_for_amber.md` (most urgent first).

## Acceptance checklist

- [x] Both model results independently verified
- [x] Raw outputs preserved
- [x] Evaluation report complete
- [x] Unseen-family limitation documented
- [x] Adaptive Data failure documented
- [x] AutoScientist status verified honestly
- [ ] Visualize screenshots captured (Amber)
- [ ] Hugging Face repository created and verified
- [ ] Hugging Face link ready
- [ ] Kaggle notebook link public and checked logged out
- [x] Website functionality verified (website thread)
- [ ] UI refinement (website thread)
- [x] Tests pass (this branch)
- [x] Security scan clean (this branch)
- [x] README and technical documentation complete
- [x] Demo script ready
- [x] LinkedIn draft ready (awaiting approval)
- [ ] GitHub PR reviewed (website thread)
- [ ] Final submission (Amber)
