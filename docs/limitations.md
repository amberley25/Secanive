# Limitations

- **Synthetic data.** All windows derive from the Astraea dataset, which is synthetic. Nothing here measures performance on real SOC telemetry.
- **Template construction.** Malicious lines come from 17 templates; benign lines are counterfactual twins; insufficient windows are redactions. A model can learn the construction rather than security reasoning. The shortcut gate limits simple format rules to 0.37 macro-F1 but cannot rule out subtler shortcuts.
- **Out-of-domain is narrow.** test_ood holds out EDR and Kubernetes families. It tests transfer to unseen log formats, not to new attack types in the wild.
- **Single run, single seed.** Arm B is one LoRA run (seed 20261216). Bootstrap CIs capture test-set sampling, not training variance.
- **One recipe, no tuning.** Hyperparameters were fixed before seeing test results; no search was run, so B is not the best possible fine-tune.
- **Prompt format matters.** Base-model scores depend heavily on output formatting (most arm A failures are contract violations, not wrong verdicts). Results are specific to prompt v2 and greedy decoding with 384 new tokens.
- **Known hard negatives.** Four dev context lines contain "Authorized red team ... Mimikatz" pentest text and some benign Azure "List Storage Account Keys" lines; they were kept and documented (`docs/data_audit.md`).
- **Adaption refinement not evaluated as a model arm.** The one Adaptive Data run failed validation and was rejected, so this project does not measure whether a successful refinement would help. AutoScientist was not run.
