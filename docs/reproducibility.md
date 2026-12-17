# Reproducibility

## Pinned inputs

| Input | Pin |
| --- | --- |
| Astraea dataset | HF revision `763ec1eb28c2df7b99e796244f1a57fc295be3dc` |
| Frozen splits | `data/frozen/manifest.json` (sha256 per file) |
| Base model | `Qwen/Qwen3.5-2B`, HF revision `15852e8c16360a2fea060d615a32b45270f8a8fc` |
| Prompt | v2 (`src/sentinel/schema.py`, `docs/prompt_versions.md`) |
| Training recipe | `RECIPE` in `scripts/06_train_lora.py`, seed 20261216 |
| Kaggle image | torch 2.11 (CUDA 13), transformers 5.20.2, peft 0.21.2, Python 3.13; torchao removed (0.10 breaks peft) |
| Hardware | Kaggle T4 (fp16) |

## Steps

```bash
pip install -r requirements.txt
PYTHONPATH=src pytest -q                           # 42 tests, incl. frozen-file rebuild check
python scripts/00_download.py                      # pinned Astraea revision
python scripts/02_build_splits.py                  # rebuilds data/frozen byte-identically
python scripts/03_build_arm_training.py            # data/arms/arm_b_train.jsonl (prompt v2)
# GPU (Kaggle notebooks in kaggle/eval and kaggle/eval_b run these):
python scripts/05_evaluate.py --arm A --model <path> --data data/frozen --splits dev test_id test_ood --out results/kaggle
python scripts/06_train_lora.py --model <path> --train data/arms/arm_b_train.jsonl --out adapters/B
python scripts/05_evaluate.py --arm B --adapter adapters/B --model <path> --data data/frozen --splits dev test_id test_ood --out results/kaggle
python scripts/07_report.py --pred results/kaggle --data data/frozen --out results --arms A B
```

`07_report.py` needs no GPU: anyone can re-score the committed raw generations.

## Known sources of nondeterminism

Greedy decoding on GPU in fp16 can differ in rare ties across hardware and library versions. LoRA training uses a fixed seed but CUDA kernels are not forced deterministic.
