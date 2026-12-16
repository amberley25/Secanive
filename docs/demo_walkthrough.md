# Demo walkthrough (about 3 minutes)

Everything shown is recorded output from the Kaggle runs, re-scored by the app against `data/frozen`. No live model is called unless `SENTINEL_MODEL` is set on the server.

1. **Problem (20 s).** A SOC analyst needs a verdict, the line that proves it, and an honest "insufficient evidence" when logs are missing. Show one window with its redacted field.
2. **Data (30 s).** Astraea's published splits are solvable by a one-line rule, so the data was rebuilt: benign twins, redacted evidence, shortcut gate at 0.37. Show the Adaption Visualize screenshots (class balance, evidence position, decoy redactions in every class). All data is synthetic.
3. **Experiment (20 s).** Base Qwen3.5-2B (A) vs LoRA fine-tune (B), identical prompt, decoding, scorer; invalid answers count as wrong.
4. **Evaluation page (45 s).** test_id macro-F1 14.9 → 89.1, valid JSON 33% → 100%. Then the per-family table: B catches 164/164 malicious windows from families seen in training, 0/76 from the unseen Azure family, 1/320 on unseen EDR and Kubernetes sources.
5. **Evidence Explorer (40 s).** One A answer that is invalid (benign but citing evidence), shown unrepaired. The same window answered correctly by B with the exact quoted line. Then a test_ood attack that B calls benign with confidence.
6. **Adaption (20 s).** Adaptive Data run on the train split: 1 of 2,000 rows passed validation (38% of verdicts rewritten), so it was rejected and documented. AutoScientist not run without an approved price.
7. **Takeaway (15 s).** Fine-tuning teaches the format and the families it sees; it does not teach transferable judgement. More diverse data is the next step.
