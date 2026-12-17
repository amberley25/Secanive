# Final submission status

Last updated: Thu 17 Dec 2026, 13:00 IST.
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
| App end to end (website thread, 17 Dec 11:20 IST, commit `099c3f1`) | App re-scores both arms from the raw generations: all metrics, CIs and paired A vs B equal `results/summary.json` (0 differences). 80 Python + 8 web tests pass; Playwright smoke of 11 routes, desktop and mobile, no console errors. Invalid outputs counted; demo analyzer labelled; 503/504 and malformed answers return no verdict. Demo windows test_id-00006, -00002, -00000, -00032 open in the Evidence Explorer with both arms' answers |
| Website UI refinement | Restrained SOC styling (graphite palette, one accent, no gradients/glow, distinct demo colour); Overview states the core contribution and the unseen-family limitation. Previous look recoverable at commit `50c6b6b` |
| PR #1 review | Frozen data unchanged vs base and matches manifest; no secrets in tree or history; no weights, databases or private files; largest files are the rejected Adaption output (5.6 MB) and arm B training file (4.2 MB), kept as evidence. Review in the PR description. PR base is the data-audit branch, not `main` |
| Local preview | Amber's laptop runs commit `ef97866` at http://localhost:8000; scores ready about 6 s after start. Restart with `.\scripts\serve.ps1` after shutdown or sign-out. Sign-in and log analysis not yet tried on the laptop |
| Hugging Face upload bundle | `/mnt/project-files/sentinelai/hf_model/` (7 files): adapter weights sha256 `20dbffbc…` equal to the Kaggle final checkpoint; loading the bundle on CPU reproduced the recorded Kaggle answer for `test_id-00006` exactly; model card leads with the unseen-family limitation |
| Docs | README, methodology, data audit, architecture, limitations, reproducibility, results, AD failure report, AutoScientist status, Visualize guide, demo script, model card |

## Completed but not independently verified

| Item | Note |
| --- | --- |
| Kaggle notebook reproducibility for third parties | runs from private datasets; needs them public (or the HF download path) to be rerun by judges |

## In progress

| Item | Status |
| --- | --- |

## Blocked

| Item | Why | Way round |
| --- | --- | --- |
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
- [x] Hugging Face repository created and verified: https://huggingface.co/Amby123/sentinelai-qwen3.5-2b-lora (PRIVATE; commit 7b9d2e1; 7 files, all sha256 match after download; logged-out request returns 401)
- [ ] Hugging Face link ready
- [ ] Kaggle links public and checked logged out (private Kaggle Model https://www.kaggle.com/models/amberleya/sentinelai-qwen3-5-2b-lora with the 7 HF files, and notebook sentinelai-arm-b-train-eval; both private, logged-out 404)
- [x] Website functionality verified (website thread)
- [x] UI refinement (website thread)
- [x] Tests pass (this branch)
- [x] Security scan clean (this branch)
- [x] README and technical documentation complete
- [x] Demo script ready
- [x] LinkedIn draft ready (awaiting approval)
- [x] GitHub PR reviewed and merged: PR #1 into main (45093d4, approved by Amber); https://github.com/amberley25/SentinelAI public, README loads logged out, fresh clone passes frozen and baseline checksums
- [ ] Final submission (Amber)
