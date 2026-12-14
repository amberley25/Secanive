# Decision log

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-14 | Do not use Astraea's published splits | A one-line rule scores F1 = 1.000 on official val (see research report §3) |
| 2026-12-14 | Template-cluster split + source-family OOD holdout | Prevents near-duplicates crossing splits; measures cross-source generalisation |
| 2026-12-14 | Core arms only (A base, B standard SFT, C Adaption-refined SFT), one seed | Dec 17 deadline; CIs via bootstrap |
| 2026-12-14 | Redaction decoys in 80% of windows of every class | At 30% decoys (benign/malicious only) the token-presence rule reached macro-F1 0.39 on fixtures; at 80% across all classes it drops to 0.21 (constant predictor 0.19) |
| 2026-12-14 | Training on Kaggle GPU by default | Kaggle link is compulsory; no GPU in the cloud container |
