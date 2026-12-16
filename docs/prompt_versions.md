# Prompt versions

| Version | Used for | Defined in |
| --- | --- | --- |
| v1 | Stored in the `messages` field of `data/frozen/*.jsonl` (built 2026-12-15). Also the prompt the rejected Adaptive Data run 1 saw. Not used to train or evaluate any arm. | `USER_TEMPLATE_V1` in `src/sentinel/schema.py` |
| v2 | **All arms (A, B, C), training and evaluation.** v1 plus the explicit output format and allowed verdicts. Approved by Amber 2026-12-16. | `USER_TEMPLATE` / `OUTPUT_FORMAT` in `src/sentinel/schema.py` |

v2 adds, between `</logs>` and `Respond with JSON only.`:

```
Output format: one JSON object with exactly these keys:
{"verdict": "malicious" | "benign" | "insufficient_evidence", "evidence": [{"line": <line number as an integer>, "quote": "<text copied exactly from that line>"}], "rationale": "<one or two sentences>", "missing_evidence": "<what information is missing>" or null}
Rules: benign cites no evidence. malicious and insufficient_evidence cite the decisive line. missing_evidence is null unless the verdict is insufficient_evidence.
```

## Reproducibility

- The frozen windows, labels, evidence lines, targets and splits are unchanged (sha256 still match `data/frozen/manifest.json`). `scripts/02_build_splits.py` pins v1, so a rebuild stays byte-identical; `tests/test_prompt_versions.py` checks this for all four splits.
- Every arm builds its prompt from the window's `lines` with `build_messages(lines)` (v2). The stored `messages` field is provenance only and must not be fed to a model.
- Training files record `prompt_version` per row; `data/arms/arm_b_train.meta.json` records the sha256 of the v2 template, the frozen file and the output.
- The frozen template targets already satisfy every v2 rule (tested), so v2 does not change what B learns, only what every arm is told.

## Why

With v1 the prompt asked for "JSON only" but never named the keys. In a CPU smoke test (Qwen3.5-0.8B, 3 dev windows) the base model invented its own keys, so 0 of 3 answers were valid and arm A would have measured format guessing, not triage. With v2 on 6 dev windows, 5 of 6 answers were valid JSON with real verdicts (smoke test only; not a result).
