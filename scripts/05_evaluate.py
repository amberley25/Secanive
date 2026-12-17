"""Run one arm on one or more frozen splits and score it. Used for arms A, B and C alike.

Same prompt (sentinel.schema.build_messages), greedy decoding, same parser for every arm.
Writes <out>/<arm>/<split>.predictions.jsonl and <split>.metrics.json.

  python scripts/05_evaluate.py --arm A --model Qwen/Qwen3.5-2B --splits dev \
      --data data/frozen --out results
  python scripts/05_evaluate.py --arm C --model Qwen/Qwen3.5-2B --adapter adapters/C \
      --splits test_id test_ood --data data/frozen --out results
"""
from __future__ import annotations

import argparse
import hashlib
import json
import platform
import time
from dataclasses import asdict
from pathlib import Path

import torch
import transformers
from transformers import AutoTokenizer

from sentinel.eval.metrics import bootstrap_ci, score_one, summary
from sentinel.schema import build_messages


def load_model(name: str, adapter: str | None, dtype: torch.dtype, device: str):
    """Qwen3.5 checkpoints are image-text-to-text; try the causal-LM class first, then the multimodal one."""
    last = None
    for cls_name in ("AutoModelForCausalLM", "AutoModelForImageTextToText"):
        try:
            cls = getattr(transformers, cls_name)
            model = cls.from_pretrained(name, dtype=dtype, device_map=device if device != "cpu" else None)
            break
        except (ValueError, KeyError, AttributeError) as e:
            last = e
    else:
        raise RuntimeError(f"could not load {name}: {last}")
    if adapter:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, adapter)
    model.eval()
    return model


def render(tok, lines: list[str]) -> str:
    msgs = build_messages(lines)
    try:
        return tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    except TypeError:
        return tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)


@torch.inference_mode()
def generate(model, tok, prompts: list[str], max_new_tokens: int, batch_size: int) -> list[str]:
    out = []
    dev = next(model.parameters()).device
    for i in range(0, len(prompts), batch_size):
        enc = tok(prompts[i : i + batch_size], return_tensors="pt", padding=True).to(dev)
        gen = model.generate(**enc, max_new_tokens=max_new_tokens, do_sample=False, temperature=None,
                             top_p=None, top_k=None, pad_token_id=tok.pad_token_id)
        out += tok.batch_decode(gen[:, enc["input_ids"].shape[1]:], skip_special_tokens=True)
        print(f"  {min(i + batch_size, len(prompts))}/{len(prompts)}", flush=True)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--arm", required=True, choices=["A", "B", "C", "Bk", "Ck"])
    ap.add_argument("--model", required=True)
    ap.add_argument("--adapter")
    ap.add_argument("--splits", nargs="+", required=True)
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--limit", type=int, help="first N windows only (smoke tests)")
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--max-new-tokens", type=int, default=384)
    ap.add_argument("--dtype", default="float16", choices=["float16", "bfloat16", "float32"])
    a = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(a.model)
    tok.padding_side = "left"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = load_model(a.model, a.adapter, getattr(torch, a.dtype), device)

    for split in a.splits:
        path = a.data / f"{split}.jsonl"
        rows = [json.loads(l) for l in path.open()][: a.limit]
        t0 = time.time()
        gens = generate(model, tok, [render(tok, r["lines"]) for r in rows], a.max_new_tokens, a.batch_size)
        secs = time.time() - t0
        scored = [score_one(r, g) for r, g in zip(rows, gens)]
        d = a.out / a.arm
        d.mkdir(parents=True, exist_ok=True)
        with (d / f"{split}.predictions.jsonl").open("w") as f:
            for r, g, s in zip(rows, gens, scored):
                f.write(json.dumps({"window_id": r["window_id"], "generation": g, **asdict(s)}, ensure_ascii=False) + "\n")
        m = summary(scored)
        m["macro_f1_ci95"] = bootstrap_ci(scored, "macro_f1")
        m["run"] = {"arm": a.arm, "model": a.model, "adapter": a.adapter, "split": split, "limit": a.limit,
                    "data_sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "dtype": a.dtype,
                    "decoding": "greedy", "max_new_tokens": a.max_new_tokens, "seconds": round(secs, 1),
                    "device": torch.cuda.get_device_name(0) if device == "cuda" else platform.processor(),
                    "transformers": transformers.__version__, "torch": torch.__version__}
        (d / f"{split}.metrics.json").write_text(json.dumps(m, indent=1))
        print(split, json.dumps({k: m[k] for k in ("n", "macro_f1", "valid_json_rate", "evidence_accuracy")}), f"{secs:.0f}s")


if __name__ == "__main__":
    main()
