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
