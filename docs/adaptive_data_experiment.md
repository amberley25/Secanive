# Adaptive Data experiment: rejected (data-quality finding)

**Outcome:** Adaption Adaptive Data was run once on the 2,000 audited training windows. Only **1 of 2,000** refined rows passed our validation gate, so the output was **rejected and never used for training or evaluation** (decision by Amber, 2026-12-16). The audited training set `data/frozen/train.jsonl` remains the only training source.

## What we ran

| Item | Value |
| --- | --- |
| Input | `data/frozen/train.jsonl` reformatted to `window_id`, `prompt` (user message, prompt v1), `completion` (template JSON answer). Dev and test sets were never uploaded. |
| Adaption datasets | upload `3f56672c-fbab-4e2b-8d98-c10c8166a536`; refined output `4246475e-b247-4688-a4a9-f26c3174c2ce` |
| Settings | prompt rephrasing, deduplication and reasoning traces off; length concise; no expansion or translation; Blueprint v1 (`/mnt` copy in project files; text in the report) asking to rewrite only the answer, keep the verdict and cited lines, and quote verbatim |
| Cost | free estimate 20 credits, ~35 min; actual 20 credits (balance 1,250 -> 1,230) |
| Privacy | post-upload scan found no credentials or real personal data (`docs/privacy_scan_2026-12-16.md`; the scan ran after the upload, stated there) |

## Validation criteria (applied to every row)

`scripts/04_validate_refined.py` joins each refined row to the frozen window by `window_id` and rejects it if any check fails:

1. The answer parses as one JSON object with the contract fields; line numbers are integers (`src/sentinel/eval/parse.py`).
2. Contract rules: benign cites no evidence; malicious and insufficient_evidence cite evidence; `missing_evidence` only for insufficient_evidence (`src/sentinel/schema.py`).
3. Verdict equals the construction label.
4. Cited line set equals the ground-truth evidence lines.
5. Every quote is a verbatim substring of the cited line.
6. The log lines and prompt are unchanged; no duplicate window IDs; non-empty rationale.

As a control, the same script accepts 2,000 of 2,000 of the original template answers.

## Results

| Measure | Rows |
| --- | --- |
| Accepted, strict gate | **1 / 2,000** |
| Line numbers written as text (`"L3"`) instead of integers | 4,109 of 4,115 citations |
| Accepted after converting `"L3"` to 3 (diagnostic only, never applied) | 273 / 2,000 |
| Verdict changed | **758 (38%)** |
| Benign windows relabelled (to malicious 294, to insufficient 310) | 604 of 800 |
| Extra lines cited beyond the correct ones | 1,232 |
| `missing_evidence` filled for a benign or malicious verdict | 947 |
| Benign answer citing evidence | 207 |
| Non-verbatim quotes | 58 |

Answers grew from 270 to 1,112 characters on average; rationales from 50 to about 390. Full per-row reasons: `data/refined/rejections.json`; summary: `data/refined/validation_summary.json`; narrative: `data/refined/VALIDATION_REPORT.md`.

## Adaption's own quality score vs our task validation

Adaption's dataset record (`GET datasets/4246475e…`, checked 2026-12-17) reports an evaluation summary for this run of **grade C → A, score 7.0 → 9.1 (+30%)**. That score rates general answer quality (fuller rationales, more detail). Our gate checks task correctness against the construction labels. The two disagree: the output reads better to a general grader but changes 38% of the verdicts and breaks the evidence contract. For a labelled classification task, a generic quality score is not a substitute for label-aware validation. (The platform has since named the dataset `log_window_classification`.)

## Why it failed

1. **Adaptive Data regenerates the whole completion.** The original answer and the Blueprint are guidance to Adaption's generator, not constraints, so it re-judged each window.
2. **The benchmark is adversarial by design.** Benign "twin" lines share their format with malicious lines, and 80% of windows contain redacted decoy fields (`<not collected>`). A general model reads these as suspicious, which explains most of the 604 relabelled benign windows. This is evidence that the hard negatives do their job.
3. **Format.** The v1 prompt did not spell out the output contract, and Adaption copied the `L1..Ln` labels from the logs into the `line` field.

## How data integrity was protected

- Only the training split was uploaded; the frozen files' sha256 still match `data/frozen/manifest.json`.
- Every refined row went through the same deterministic gate; nothing was hand-picked or silently repaired.
- The rejected output lives only under `data/refined/` and is not referenced by any training or evaluation script; the arm B training file is built from `data/frozen/train.jsonl` (`scripts/03_build_arm_training.py`).
- A reasoning-only re-run (verdict and evidence copied from the frozen file, Adaption writing only the rationale) was designed but not run: Amber chose to spend no more credits.
