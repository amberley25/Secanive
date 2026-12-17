# Decision log

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-14 | Do not use Astraea's published splits | A one-line rule scores F1 = 1.000 on official val (see research report §3) |
| 2026-12-14 | Template-cluster split + source-family OOD holdout | Prevents near-duplicates crossing splits; measures cross-source generalisation |
| 2026-12-14 | Core arms only (A base, B standard SFT, C Adaption-refined SFT), one seed | Dec 17 deadline; CIs via bootstrap |
| 2026-12-14 | Redaction decoys in 80% of windows of every class | At 30% decoys (benign/malicious only) the token-presence rule reached macro-F1 0.39 on fixtures; at 80% across all classes it drops to 0.21 (constant predictor 0.19) |
| 2026-12-14 | Training on Kaggle GPU by default | Kaggle link is compulsory; no GPU in the cloud container |
| 2026-12-15 | Use only "evident" malicious templates (17 families, 3,162 lines) | After narrative removal 5,364 malicious lines show nothing malicious; keeping them would train on label noise |
| 2026-12-15 | Counterfactual benign twins; exactly one special line per window | Line header/key-set alone separated the classes; twins make format carry no label (format probes now <= 0.33) |
| 2026-12-15 | Redact exactly the twin-changed spans for insufficient_evidence | The redacted line then lacks precisely the information that distinguishes it from its benign twin |
| 2026-12-15 | OOD = EDR + Kubernetes families | Both have evident templates and are absent from training; netflow had no evident templates |
| 2026-12-16 | Base model for all three arms: Qwen3.5-2B (was Qwen3.5-0.8B) | Adaption's live AutoScientist model list (`GET /api/v1/autoscientist/models`, 2026-12-16) no longer offers Qwen3.5-0.8B; the smallest Qwen3.5 is 2B. Same family, architecture and tokenizer, Apache-2.0, 2.27B vs 0.87B parameters. A, B and C all use 2B, so the comparison stays like-for-like; the "sub-1B" framing is dropped. Kaggle T4 evaluation and fallback LoRA training take about 2-2.5x longer (estimate) |
| 2026-12-16 | Upload only `data/frozen/train.jsonl` to Adaption, reformatted as window_id / prompt (user message) / completion (template target) | Needed for the free adapt quote and for arm C. Dev, test_id and test_ood are never uploaded |
| 2026-12-16 | Adaptive Data settings: prompt rephrase, dedup, reasoning traces off; length concise; no expansion or translation; Blueprint v1 (rewrite only the JSON answer, keep verdict and cited lines, verbatim quotes) | Log lines must stay byte-identical so the verify gate can check evidence; approved cost cap 20 credits |
| 2026-12-16 | Prompt v2 for all arms: explicit output keys and allowed verdicts (Amber approved) | v1 never named the keys, so the base model could not produce the contract; see `docs/prompt_versions.md`. Frozen windows, labels and splits unchanged |
| 2026-12-16 | Adaptive Data run 1 output rejected for training (Amber) | Strict gate accepted 1/2,000; 38% verdicts changed, 604 benign windows relabelled. Audited `data/frozen/train.jsonl` stays the trusted source. See `data/refined/VALIDATION_REPORT.md` |
