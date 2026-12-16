"""Fallback trainer for arms B and C on a Kaggle T4 (used only if AutoScientist is late or unaffordable).

One pinned LoRA recipe for both arms; only the completion file differs. Loss on the assistant answer only.

  python scripts/06_train_lora.py --model Qwen/Qwen3.5-2B --train data/refined/arm_b_train.jsonl --out adapters/Bk
  python scripts/06_train_lora.py --model Qwen/Qwen3.5-2B --train data/refined/arm_c_train_accepted.jsonl --out adapters/Ck
Input rows need: prompt (user message, as in the frozen data) and completion (JSON answer).
"""
from __future__ import annotations

import argparse
import json
import math
import random
import time
from pathlib import Path

import torch
from peft import LoraConfig, get_peft_model
from transformers import AutoTokenizer, get_cosine_schedule_with_warmup

from sentinel.schema import SYSTEM_PROMPT

RECIPE = {"lora_r": 16, "lora_alpha": 32, "lora_dropout": 0.05, "epochs": 2, "lr": 2e-4, "warmup_ratio": 0.03,
          "micro_batch": 2, "grad_accum": 8, "max_len": 1280, "seed": 20261216,
          "target_modules": ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]}


def encode(tok, prompt: str, completion: str, max_len: int):
    msgs = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}]
    try:
        head = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    except TypeError:
        head = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    h = tok(head, add_special_tokens=False)["input_ids"]
    c = tok(completion + tok.eos_token, add_special_tokens=False)["input_ids"]
    ids = (h + c)[:max_len]
    labels = ([-100] * len(h) + c)[:max_len]
    return ids, labels


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--train", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--smoke", action="store_true", help="tiny CPU check: micro_batch 1, max_len 768, 1 epoch")
    a = ap.parse_args()
    if a.smoke:
        RECIPE.update(micro_batch=1, grad_accum=2, max_len=768, epochs=1)

    random.seed(RECIPE["seed"]); torch.manual_seed(RECIPE["seed"])
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(a.model)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    import transformers
    model = None
    for cls in ("AutoModelForCausalLM", "AutoModelForImageTextToText"):
        try:
            model = getattr(transformers, cls).from_pretrained(a.model, dtype=torch.float16 if dev == "cuda" else torch.float32)
            break
        except (ValueError, KeyError):
            continue
    model.to(dev)  # frozen base in fp16 on GPU; LoRA weights are kept in fp32 by peft
    model.gradient_checkpointing_enable()
    model.enable_input_require_grads()
    model = get_peft_model(model, LoraConfig(r=RECIPE["lora_r"], lora_alpha=RECIPE["lora_alpha"],
                                             lora_dropout=RECIPE["lora_dropout"], task_type="CAUSAL_LM",
                                             target_modules=RECIPE["target_modules"]))
    rows = [json.loads(l) for l in a.train.open()][: a.limit]
    data = [encode(tok, r["prompt"], r["completion"], RECIPE["max_len"]) for r in rows]
    steps_per_epoch = math.ceil(len(data) / (RECIPE["micro_batch"] * RECIPE["grad_accum"]))
    total = steps_per_epoch * RECIPE["epochs"]
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=RECIPE["lr"], weight_decay=0.0)
    sched = get_cosine_schedule_with_warmup(opt, int(RECIPE["warmup_ratio"] * total), total)
    scaler = torch.amp.GradScaler(enabled=dev == "cuda")
    model.train(); t0 = time.time(); log = []
    for ep in range(RECIPE["epochs"]):
        order = list(range(len(data))); random.shuffle(order)
        for s in range(0, len(order), RECIPE["micro_batch"] * RECIPE["grad_accum"]):
            group = order[s : s + RECIPE["micro_batch"] * RECIPE["grad_accum"]]
            for m in range(0, len(group), RECIPE["micro_batch"]):
                batch = [data[i] for i in group[m : m + RECIPE["micro_batch"]]]
                L = max(len(x[0]) for x in batch)
                ids = torch.tensor([x[0] + [tok.pad_token_id] * (L - len(x[0])) for x in batch], device=dev)
                lab = torch.tensor([x[1] + [-100] * (L - len(x[1])) for x in batch], device=dev)
                att = torch.tensor([[1] * len(x[0]) + [0] * (L - len(x[0])) for x in batch], device=dev)
                with torch.autocast(dev, dtype=torch.float16, enabled=dev == "cuda"):
                    loss = model(input_ids=ids, attention_mask=att, labels=lab).loss / math.ceil(len(group) / RECIPE["micro_batch"])
                scaler.scale(loss).backward()
            scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt); scaler.update(); opt.zero_grad(); sched.step()
            log.append({"epoch": ep, "step": len(log) + 1, "loss": float(loss.detach()) * math.ceil(len(group) / RECIPE["micro_batch"])})
            if len(log) % 10 == 0 or len(log) <= 2:
                print(log[-1], f"{time.time() - t0:.0f}s", flush=True)
        # checkpoint after every epoch, so a run cut short still leaves a usable, documented adapter
        ck = a.out / f"epoch{ep + 1}"
        ck.mkdir(parents=True, exist_ok=True)
        model.save_pretrained(ck)
        (ck / "train_log.json").write_text(json.dumps({"recipe": RECIPE, "rows": len(data), "epochs_done": ep + 1,
                                                       "seconds": round(time.time() - t0), "log": log}, indent=1))
        print(f"saved checkpoint {ck} after {time.time() - t0:.0f}s", flush=True)
    a.out.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(a.out)
    (a.out / "train_log.json").write_text(json.dumps({"recipe": RECIPE, "rows": len(data), "train_file": str(a.train),
                                                      "seconds": round(time.time() - t0), "log": log}, indent=1))


if __name__ == "__main__":
    main()
