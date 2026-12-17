# Demo script (about 4 minutes)

Every example below is a **real recorded model output** from the Kaggle runs (`results/kaggle/{A,B}/test_id.predictions.jsonl`), re-scored by the app against the frozen test file. No live model is called unless `SENTINEL_MODEL` is set on the server. Open each window in the app's Evidence Explorer by its ID.

## 1. The problem (20 s)
An analyst triaging alerts needs three things: a verdict, the exact log line that proves it, and an honest "I can't tell" when the logs that would decide it were never collected. A model that guesses confidently is worse than one that says what is missing.

## 2. The approach (30 s)
- Data: synthetic windows of 4–8 log lines from the Astraea dataset, rebuilt after an audit showed its published splits were solvable by a one-line rule. Each attack line has a benign "twin"; insufficient-evidence windows redact exactly the decisive fields; decoy redactions appear in every class.
- Output contract: one JSON object with verdict, evidence (line + exact quote), rationale, missing evidence.
- Experiment: base Qwen3.5-2B (A) vs the same model with a LoRA fine-tune (B). Same prompt, decoding and scorer; invalid answers count as wrong.
- Show the Visualize screenshots here (class balance, evidence position, redactions by class) — only those actually captured.

## 3. Malicious example — `test_id-00006` (30 s)
Line 1: Windows event 4663, a process in `C:\Windows\Temp\svchost.exe` opening `lsass.exe` with access mask 0x1010 (credential dumping pattern).
- B: `malicious`, cites line 1 with the exact text. Correct verdict and evidence.
- A: invalid output (breaks the JSON contract), counted as wrong.

## 4. Benign example — `test_id-00002` (20 s)
Same log sources as above, including a Run-key registry write for Teams/OneDrive from Program Files: the benign twin of an attack pattern.
- B: `benign`, no evidence cited, as the contract requires.
- A: invalid output.

## 5. Insufficient-evidence example — `test_id-00000` (30 s)
Line 2 is the same lsass access event, but `ProcessName=<not collected>`.
- B: `insufficient_evidence`, cites line 2, missing evidence: "the redacted fields on the cited line (e.g. command line, target or destination)".
- A: `benign`, a confident wrong call.
Point out the evidence highlight and the missing-evidence panel in the app.

## 6. Base vs fine-tuned (30 s) — Evaluation page
| | Known sources (642) | Unseen sources (800) |
|---|---|---|
| Macro-F1 A → B | 14.9 → 89.1 | 11.1 → 38.6 |
| Valid JSON A → B | 33% → 100% | 17% → 100% |
| Evidence accuracy A → B | 5% → 78% | 2% → 13% |
The base model mostly fails the format: it cites evidence for benign verdicts and quotes every line until it runs out of tokens. It also calls most attacks benign.

## 7. Known vs unseen (40 s) — per-family table
- B flags 164 of 164 malicious windows from attack families it trained on.
- `test_id-00032`: an Azure "Create role assignment, role=Contributor" by an unusual caller (line 4). Its family was never in training. B answers `benign`, no hesitation. Across that family: 0 of 76 flagged.
- On unseen EDR and Kubernetes sources: 1 of 320 flagged.
- B's rationales are also short templates ("Line 1 shows the malicious activity."): it learned the format of an explanation, not the reasoning.

## 8. Adaptive Data (25 s)
We ran Adaption's Adaptive Data on the 2,000 training rows (20 credits). Adaption's own grader scored the result C → A, but our label-aware validation accepted only 1 of 2,000 rows: 38% of verdicts changed and the evidence format broke. We rejected it and trained only on the audited data. AutoScientist was not run (no runs on the account).

## 9. What we learned / next (25 s)
- Fine-tuning a 2B model on 2,000 synthetic windows teaches the output contract, evidence citation and abstention on familiar formats.
- It does not teach what makes an unseen attack malicious; the honest headline is the per-family table, not macro-F1.
- Next: many more attack families and sources, family-held-out validation during training, and data refinement constrained to keep labels fixed.
