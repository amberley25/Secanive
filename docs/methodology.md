# Methodology

## Question

Does standard supervised fine-tuning teach a compact model (Qwen3.5-2B) to triage security log windows with **grounded evidence** and **explicit uncertainty**, on log sources it has seen (in-domain) and on sources it has never seen (out-of-domain)?

## Data (all synthetic)

Built from the Astraea Unified Threat Dataset (Apache-2.0, revision `763ec1eb`), after an audit showing its published splits are solvable by a one-line rule (`docs/data_audit.md`). Each example is a **window** of 4–8 log lines with exactly one "special" line:

| Verdict | Construction |
| --- | --- |
| malicious | one line from 17 evidently malicious templates |
| benign | that line's counterfactual benign twin (same format, harmless values) |
| insufficient_evidence | the malicious line with exactly the decisive fields redacted (`<not collected>`) |

Decoy redactions appear in 80% of windows of every class, so "has a redaction" does not reveal the label. A shortcut gate (format and token rules) must score at most 0.37 macro-F1 on every frozen split.

| Split | Windows | Purpose |
| --- | --- | --- |
| train | 2,000 | arm B training |
| dev | 234 | sanity checks only |
| test_id | 642 | in-domain test, scored once per arm |
| test_ood | 800 | out-of-domain test: EDR and Kubernetes families absent from training |

Frozen files and sha256 hashes: `data/frozen/manifest.json`. No split was changed after freezing.

## Arms

| Arm | Model | Training |
| --- | --- | --- |
| A | Qwen3.5-2B (HF revision `15852e8c`) | none |
| B | same base + LoRA | 2,000 training windows, template answers (`scripts/06_train_lora.py`: r 16, alpha 32, dropout 0.05, all attention and MLP projections, 2 epochs, lr 2e-4 cosine, 3% warmup, effective batch 16, max 1,280 tokens, loss on the answer only, seed 20261216) |

Both arms receive the identical prompt (v2, `docs/prompt_versions.md`), greedy decoding, max 384 new tokens, fp16 on a Kaggle T4, and the same parser.

## Metrics (`src/sentinel/eval/metrics.py`, `scripts/07_report.py`)

- **Macro-F1** over the three verdicts; **per-class precision, recall, F1**; 3x4 **confusion matrix** (extra column for invalid output).
- **Invalid output**: anything that does not parse or breaks the contract is counted as a wrong prediction for every class, never dropped.
- **Insufficient-evidence precision and recall**, and **confident wrong-call rate**: share of insufficient windows answered benign or malicious.
- **Evidence accuracy**: on malicious and insufficient windows, the cited line set equals the true line.
- **Verbatim quote rate**: every quote is an exact substring of the cited line (made-up quotes are measured, not hidden).
- **Valid JSON rate**.
- **Uncertainty**: 95% bootstrap CIs (2,000 resamples) and a paired bootstrap for B minus A on the same windows.

`scripts/07_report.py` recomputes all numbers from the raw generations and the frozen files, and refuses prediction files that do not cover a split exactly.

## Rejected experiment

Adaption Adaptive Data refinement of the training set was run once and rejected (1 of 2,000 rows passed validation). See `docs/adaptive_data_experiment.md`. Its output is not used anywhere.
