---
license: apache-2.0
base_model: Qwen/Qwen3.5-2B
library_name: peft
tags: [lora, security, log-triage, synthetic-data]
---

# SentinelAI LoRA adapter for Qwen3.5-2B (arm B)

A LoRA adapter that makes Qwen3.5-2B answer one JSON object per security log window: a verdict (malicious, benign, insufficient_evidence), the decisive line with an exact quote, a short rationale, and what evidence is missing when the window cannot be judged.

**Research artifact, not a security product.** Trained and evaluated only on synthetic data.

## Training

- Base: `Qwen/Qwen3.5-2B`, revision `15852e8c16360a2fea060d615a32b45270f8a8fc`.
- Data: 2,000 synthetic windows (`data/frozen/train.jsonl`), built from the Astraea Unified Threat Dataset (Apache-2.0) after a shortcut audit; targets are template answers. Prompt v2.
- Recipe: LoRA r 16, alpha 32, dropout 0.05 on q/k/v/o/gate/up/down projections; 2 epochs; lr 2e-4 cosine, 3% warmup; effective batch 16; max 1,280 tokens; loss on the answer only; fp16 on one Kaggle T4; seed 20261216. Fixed before any test result was seen.

## Evaluation

Compared against the untrained base (arm A) with the identical prompt, greedy decoding (384 new tokens), parser and scorer, on:
- test_id: 642 windows from log sources seen in training;
- test_ood: 800 windows from EDR and Kubernetes sources never seen in training.

Metrics, confidence intervals and the paired A vs B comparison: `results/RESULTS.md` in the GitHub repository. Invalid outputs count as wrong.

## Use

Load the base model at the pinned revision and apply this adapter with `peft.PeftModel.from_pretrained`, exactly as `scripts/05_evaluate.py --adapter <folder>` does in the GitHub repository.
Prompt construction: `sentinel.schema.build_messages` (prompt v2), with the chat template's `enable_thinking=False`.

## Limitations

Synthetic, template-built data; the out-of-domain split covers only two unseen source families; one training seed; no hyperparameter search. Do not use for real alert triage. See `docs/limitations.md`.
