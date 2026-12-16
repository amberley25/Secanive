# Architecture

```mermaid
flowchart LR
  A[Astraea Unified Threat Dataset<br/>pinned rev 763ec1eb, synthetic] --> B[Audit + canonicalise<br/>scripts/02_build_splits.py]
  B --> C[Windows: 4-8 lines, one special line<br/>malicious / benign twin / redacted]
  C --> D[Shortcut gate<br/>max macro-F1 0.37 per split]
  D --> E[(data/frozen<br/>train 2000, dev 234,<br/>test_id 642, test_ood 800<br/>sha256 manifest)]
  E --> F[Prompt v2 + template answers<br/>scripts/03_build_arm_training.py]
  F --> G[Arm B: LoRA SFT on Qwen3.5-2B<br/>Kaggle T4, scripts/06_train_lora.py]
  E --> H[Evaluation harness<br/>scripts/05_evaluate.py]
  I[Arm A: base Qwen3.5-2B] --> H
  G --> H
  H --> J[Raw generations<br/>results/kaggle/ARM/split.predictions.jsonl]
  J --> K[Re-scoring + bootstrap CIs<br/>scripts/07_report.py]
  K --> L[results/RESULTS.md, summary.json]
  J --> M[Web app: recorded predictions,<br/>re-scored against data/frozen]
  F -.train split only.-> N[Adaption Adaptive Data run 1<br/>rejected, docs/adaptive_data_experiment.md]
  E -.train-only profile.-> O[Adaption Visualize<br/>dataset sentinel_train_profile]
```

Design rules:

- Test splits never leave the repository or Kaggle private datasets; only the train split (and a train-only profile) was uploaded to Adaption.
- Every reported number is recomputed from raw generations by one script; invalid outputs count as wrong.
- Both arms see the same prompt, decoding settings, parser and hardware.
