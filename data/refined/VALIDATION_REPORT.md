# Adaptive Data run 1: validation report (2026-12-16)

> **Status: rejected for training (Amber, 2026-12-16).** Kept as a record only.

- Input: Adaption dataset `3f56672c…` (2,000 rows from `data/frozen/train.jsonl`). Output dataset `4246475e-b247-4688-a4a9-f26c3174c2ce`, status succeeded, 2,000 rows.
- Settings: prompt rephrase, dedup and reasoning traces off; length concise; Blueprint v1; no expansion or translation.
- Credits: 1,250 before, 1,230 after (20 used, as quoted).
- Frozen train file unchanged (sha256 `cd4e8fc2…` matches manifest). Prompts unchanged (`enhanced_prompt` is null).

## Strict gate (`scripts/04_validate_refined.py`, existing contract)

Accepted **1 of 2,000**. Main cause: Adaption wrote evidence line numbers as strings (`"L3"`) in 4,109 of 4,115 citations, which the contract rejects as malformed; 1,124 answers were also wrapped in a ```json fence (the parser tolerates the fence).

## Diagnostic only: after converting "L3" to 3 (not applied to arm C)

Accepted **273 of 2,000**.

| Failure | Rows |
| --- | --- |
| Cited lines differ from ground truth | 1,385 (1,232 of them add extra lines to the correct ones) |
| Contract: `missing_evidence` filled for a benign or malicious verdict | 947 |
| Contract: benign answer cites evidence | 207 |
| Verdict changed | 758 (38%) |
| Quote not verbatim | 58 |

Verdict changes (gold -> Adaption): benign -> insufficient_evidence 310, benign -> malicious 294, insufficient -> malicious 75, malicious -> insufficient 68, insufficient -> benign 8, malicious -> benign 3. Verdict kept: malicious 729/800, insufficient 317/400, benign 196/800.

## Before / after

| Statistic | Template (arm B) | Adaption (raw output) |
| --- | --- | --- |
| Completion length, chars (mean / median) | 270 / 262 | 1,112 / 1,067 |
| Rationale length, chars (mean) | 50 | 388 (parseable rows) |
| Distinct completions | 1,201 | 2,000 |

## Reading

Adaption rewrote the whole answer rather than only the rationale, and re-judged the windows: it treats benign twins and redacted decoy lines as suspicious far more often than the construction labels do. Under our gate, run 1 does not yield a usable arm C (AutoScientist needs at least 1,000 rows).
