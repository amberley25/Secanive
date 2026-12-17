# Results and interpretation

All numbers come from `results/RESULTS.md` (official metrics, `scripts/07_report.py`) and `results/diagnostics.md` (diagnostic breakdowns, `scripts/08_diagnose.py`), both recomputed from the committed raw generations in `results/kaggle/`. Arm A's original report is frozen in `results/baseline_A/` with checksums.

## Key research finding

SentinelAI demonstrates that fine-tuning can substantially improve structured output compliance and performance on familiar attack families without producing reliable generalisation to unfamiliar threats.

The experiment highlights an important distinction: **a model that produces valid, evidence-formatted security assessments is not necessarily a model that can reliably identify malicious activity.** The fine-tuned model answers in perfect JSON with verbatim evidence, yet flagged 0 of 76 and 1 of 320 malicious windows from attack families it had not seen, calling them benign.

This negative result is a central finding of the project, not a limitation hidden behind aggregate metrics.

## Headline

| Test set | Metric | A: base Qwen3.5-2B | B: LoRA fine-tune | B minus A (95% CI) |
| --- | --- | --- | --- | --- |
| test_id (642) | Macro-F1 | 14.9 | 89.1 | +74.1 [+70.3, +77.8] |
| test_id | Valid JSON | 33.3 | 100.0 | +66.7 |
| test_id | Evidence accuracy | 5.2 | 78.2 | +72.9 |
| test_id | Insufficient-evidence recall | 2.5 | 97.5 | +95.1 |
| test_ood (800) | Macro-F1 | 11.1 | 38.6 | +27.4 [+23.4, +31.3] |
| test_ood | Valid JSON | 17.1 | 100.0 | +82.9 |
| test_ood | Evidence accuracy | 1.5 | 12.7 | +11.2 |
| test_ood | Malicious recall | 3.1 | 0.3 | worse |
| test_ood | Confident wrong call on insufficient | 11.9 | 62.5 | +50.6 (worse) |

## What fine-tuning fixed

- **Output contract.** B produced valid JSON for 100% of windows on every split; A for 17–39%. A's failures were mostly instruction following: it cited evidence for benign verdicts (55% of test_id answers) and quoted every log line until it hit the 384-token cap (10%).
- **Recognising missing evidence in familiar formats.** On test_id B found 119 of 122 insufficient windows and never claimed insufficient evidence wrongly (precision 100%).

## What it did not learn

**B detects only attack families it saw in training.** Malicious recall by family (`results/diagnostics.md`):

| Family group | Malicious windows | Called malicious by B |
| --- | --- | --- |
| test_id, families present in training (7 families, new template signatures) | 164 | 164 (100%) |
| test_id, `azure_contributor_grant` (family absent from training) | 76 | 0 |
| test_ood, EDR and Kubernetes families (absent from training) | 320 | 1 |

Every malicious window from an unseen family was called **benign**, with valid JSON and no hesitation. On test_ood B also labels 99 of 160 insufficient windows benign, so its confident-wrong rate on insufficient windows (62.5%) is worse than A's (11.9%, where most of A's errors were invalid output instead).

Training loss fell below 0.001 within about 40 of 250 steps (`results/kaggle/B/train/train_log.json`), and dev (all families seen in training) scored 100%. Together these indicate B memorised the 12 training families' patterns rather than learning what makes a log line malicious. The template-built data (17 families) gives too little diversity to teach transferable judgement; this is the main limitation of the experiment, not a tuning problem.

## What this means

- Fine-tuning a 2B model on 2,000 synthetic windows reliably teaches the **format** and **evidence citation**, and in-distribution detection, but **not generalisation to new attack families or new log sources**.
- The macro-F1 gain on test_ood (+27.4) comes from format compliance and benign answers, not from detecting attacks. Reporting macro-F1 alone would hide this.
- A model that confidently says "benign" to unseen attacks is unsafe for triage. The right next step is more diverse training data (more families and sources), which is what an adaptive data refinement step would need to add.

## Not done, on purpose

- The epoch-1 checkpoint exists but was not evaluated on the test sets: choosing between checkpoints on test data would be tuning against the test set.
- No hyperparameter search; one seed.
