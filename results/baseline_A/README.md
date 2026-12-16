# Arm A baseline (frozen)

Base Qwen3.5-2B, prompt v2, greedy, 384 new tokens, Kaggle T4, commit `2177656`, git tag `baseline-arm-a`.
This folder is a read-only copy of the arm A report as first generated. Raw generations are in `results/kaggle/A/`.
`SHA256SUMS` (run from `results/`: `sha256sum -c baseline_A/SHA256SUMS`) proves none of these files change when arm B is added.
The combined A vs B report (`results/RESULTS.md`) recomputes arm A from the same raw files with the same code.
