# AutoScientist status

**AutoScientist was not used to train any model in this project.** Both models were run on Kaggle: arm A (base) and arm B (LoRA fine-tune with `scripts/06_train_lora.py`).

## Evidence (checked 2026-12-17 via the Adaption API)

- `autoscientist.list()` returns **0 runs** for this account.
- Adaption datasets on the account: `3f56672c…` (training-set upload, now named `log_window_classification` by the platform), `4246475e…` (rejected Adaptive Data output, see `docs/adaptive_data_experiment.md`), `ec7d7ba2…` (`sentinel_train_profile`, for Visualize). No training dataset was submitted to AutoScientist.
- Credits: 1,250 at start, 1,230 now; the only spend was the 20-credit Adaptive Data run.

## What was done with AutoScientist (free calls only)

- `list_models` (2026-12-16 and 2026-12-17): Qwen3.5-0.8B is no longer offered; the smallest Qwen3.5 is **Qwen/Qwen3.5-2B** (SFT/DPO, LoRA or full). This is why the whole experiment moved to Qwen3.5-2B, so an AutoScientist run would be comparable with the Kaggle arms.
- `recommend_hyperparams` for Qwen3.5-2B on dataset `4246475e…` returned: LoRA r 16, alpha 32, all linear layers, 1 epoch, lr 1e-5, cosine schedule, batch "max". Recorded only; our Kaggle recipe (2 epochs, lr 2e-4) was fixed independently before results.

## Cost

The API has no estimate mode and returns no price. The price is shown only on the order summary in the Adaption app. Steps to read it without paying are in the action guide; no AutoScientist run will be started without Amber's explicit approval.

## What a run would do

Fine-tune Qwen3.5-2B with LoRA on an uploaded prompt/completion dataset (minimum 1,000 rows) and iterate on hyperparameters (default up to 3 iterations), returning a trained model and its metrics. It would be a third arm trained on Adaption's infrastructure; it would not change the finding that 2,000 template-built windows do not teach unseen attack families.
