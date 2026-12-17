# Input-leakage audit (read-only)

Date: 17 Dec 2026. Code and data audited at `main` @ `45093d4`.

**Nothing was modified for this audit.** No data, frozen splits, prompts, training files, models, adapters, predictions or evaluation results were changed; this document is the only file added. All checks were run read-only against `data/frozen/`, `data/arms/arm_b_train.jsonl` and the code paths cited below.

**Trigger.** Adaption Visualize on the training profile (`sentinel_train_profile`, 2,000 train rows) showed: `target_chars` = 136 for all 800 benign rows (malicious 240–405, insufficient 313–516); `redacted_fields_in_window` mean 2.18 for benign and malicious vs 3.68 for insufficient; evidence metadata present only on the 1,200 non-benign rows. The question was whether any of this reaches the model.

**Summary: 0 FAIL, 8 PASS, 2 WARNING.** No label, answer, attack family or profile field is an input to the model in training or inference. The two warnings are cues *inside the log text itself*: one intended and bounded (redaction count), one newly found (an EDR alert rule name), and neither inflates the reported results.

## 1. What the model receives

| Step | Code | Content |
|---|---|---|
| System message | `src/sentinel/schema.py:12-15` | fixed string, identical for every window |
| User message | `src/sentinel/schema.py:38-44` (prompt v2) | fixed instruction text and output contract; the only variable part is `{logs}` |
| Log formatting | `src/sentinel/schema.py:50-52` (`format_logs`) | `L1: <line 1>` … `Ln: <line n>` from the window's `lines` |
| Message builder | `src/sentinel/schema.py:55-59` (`build_messages`) | system + user message from `lines` only |
| Training prompt | `scripts/03_build_arm_training.py:33-35` | `prompt = build_messages(r["lines"])[1]["content"]`; `completion = r["target"]` |
| Training loss | `scripts/06_train_lora.py:29-38` (`encode`) | prompt tokens labelled -100 (no loss); loss only on the answer tokens |
| Inference prompt | `scripts/05_evaluate.py:48-53` (`render`), `:94` | `render(tok, r["lines"])` |
| Scoring | `scripts/05_evaluate.py:96`; `src/sentinel/eval/metrics.py:26-39` (`score_one`) | gold `verdict` and `evidence_lines` are read only here, after generation |

The fixed template names the three verdict words (`malicious`, `benign`, `insufficient_evidence`) as allowed answers. That text is identical for every window, so it carries no per-window label information.

## 2. Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Training input is the log lines only | PASS | All 2,000 rows of `data/arms/arm_b_train.jsonl` have `prompt == build_messages(lines)[1]["content"]` exactly (2,000 / 2,000) |
| 2 | Inference input is the log lines only | PASS | `scripts/05_evaluate.py:94` passes only `r["lines"]`; no other row field is read before generation |
| 3 | Gold labels used only after generation | PASS | `src/sentinel/eval/metrics.py:26-39` reads `verdict` and `evidence_lines` to score an already generated answer |
| 4 | `target` text and `target_chars` not in the input | PASS (output-side) | see section 3. No prompt contains its own target (0 / 2,000) |
| 5 | `verdict`, `family`, `window_id`, `special_line_id` not in the input | PASS | 0 prompts contain any of the 12 training family names, their window ID, their special line ID or their target |
| 6 | `evidence_position`, `evidence_source`, `redacted_fields_in_window`, `target_chars` not in the input | PASS | these columns exist only in the Visualize profile CSV built for Adaption; no training or evaluation script reads it |
| 7 | Frozen `messages` field (prompt v1) unused | PASS | frozen rows still carry the original v1 `messages`; training and evaluation rebuild v2 prompts from `lines` (`docs/prompt_versions.md`) |
| 8 | No test windows in training | PASS | arm B training IDs = the 2,000 `train` IDs; no decisive line ID or decisive line text shared with dev, test_id or test_ood (`results/VERIFICATION.md`, `scripts/09_verify_results.py`) |
| 9 | Redaction count differs by class | WARNING (input cue, intended, bounded) | section 4 |
| 10 | Label-like word in OOD log text | WARNING (input cue, did not affect results) | section 5 |

## 3. Why `target_chars` is not leakage

`target_chars` is the length of the **training answer**, the text the model is trained to *produce* (`completion`), not text it reads. Every benign window has the same fixed answer:

```json
{"verdict": "benign", "evidence": [], "rationale": "No line shows malicious activity; all lines are routine.", "missing_evidence": null}
```

which is 136 characters, so benign `target_chars` is constant (1 distinct benign target vs 800 distinct malicious and 400 distinct insufficient targets). Because loss is computed on answer tokens only and the answer is never part of the prompt (`scripts/06_train_lora.py:29-38`), the model cannot condition on its length. At inference there is no target at all. Likewise, "evidence metadata only on non-benign rows" reflects the output contract (a benign answer cites no line), not an input.

Consequence for interpretation: benign rationales are a single template, so the fine-tuned model's rationales are templated too. Rationale quality is not a measured result.

## 4. Redaction-count signal (WARNING)

The redaction token `<not collected>` is part of the log text the model reads. By construction, every insufficient-evidence window has its decisive line redacted (400 / 400 in train; 0 / 800 malicious decisive lines), and decoy redactions on non-decisive fields appear in most windows of every class. So insufficient windows carry more redactions on average (3.68 vs 2.18).

How strong is the count alone?
- Data audit shortcut gate (`docs/data_audit.md:51-57`, threshold 0.40 macro-F1): "two or more redactions" scores 0.37 (dev), 0.30 (test_id), 0.30 (test_ood); "redaction token present" 0.22–0.25.
- Fitted on train for this audit, "≥ 2 redactions → insufficient" gives insufficient-class precision 0.27 (test_id) and 0.29 (test_ood), recall 0.79 and 1.00.

Arm B's insufficient-evidence precision is 100% on both test sets and its recall on test_ood is 37.5%, a pattern a count rule cannot produce (the rule has precision under 0.3 and recall 1.0 on test_ood). This indicates B keys on **which line** is redacted, the decisive one, which is the behaviour the task intends ("the deciding field was not collected"). The signal is nonetheless a property of the synthetic construction: real missing telemetry is rarely marked so uniformly.

## 5. EDR alert rule name (WARNING, newly found)

In test_ood, 30 malicious windows (family `edr_recon_cmd`) contain an EDR alert line with `rule=Suspicious_Process_Creation`. No benign or insufficient window in any split contains "suspicious". This is realistic vendor alert text, but it is a lexical cue to the label. It exists only in the out-of-domain test set (not in train or test_id), so it could only have made test_ood easier. It did not: arm B flagged 0 of these 30 as malicious and arm A flagged 1. Other label-like words ("threat", "t1") occur in training windows of all classes at similar rates and carry no class signal.

## 6. Implications for the reported results

- **No result is inflated by leakage.** The headline numbers in `results/RESULTS.md` stand as reported.
- **In-domain scores partly reflect the synthetic construction.** Benign twins, uniform redaction markers and 17 attack families make test_id easier than real triage. The 89.1 test_id macro-F1 measures learning this benchmark's patterns for familiar families, not real-world detection.
- **Insufficient-evidence results depend on redaction markers.** The model's strong abstention behaviour is learned from explicit `<not collected>` markers on the decisive line; it should not be read as general uncertainty awareness.
- **The generalisation failure is, if anything, understated.** The only label-like cue in test_ood favoured detection, yet the fine-tuned model still detected 1 of 320 malicious OOD windows (0 of 30 in the family carrying that cue). This reinforces the project's key finding: valid, evidence-formatted output is not the same as reliable threat detection.

## 7. How to reproduce the checks

All checks are read-only and need no GPU: rebuild prompts with `sentinel.schema.build_messages` and compare with `data/arms/arm_b_train.jsonl`; search prompts for `family`, `window_id`, `special_line_id` and `target` values; count `<not collected>` per window and per decisive line in `data/frozen/*.jsonl`; search window text for label-like words per verdict. Independent metric recomputation: `PYTHONPATH=src python scripts/09_verify_results.py --out results/VERIFICATION.md`.
