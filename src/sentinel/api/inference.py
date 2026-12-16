"""Optional live inference with a real model (arm A base, or arm B with its LoRA adapter).

Off unless SENTINEL_MODEL is set (a local path or Hugging Face id of Qwen3.5-2B);
SENTINEL_ADAPTER adds the arm B LoRA adapter. Uses exactly the evaluation
setup of scripts/05_evaluate.py: prompt v2 via sentinel.schema.build_messages,
thinking disabled, greedy decoding, the same parser. A response that does not
parse or breaks the contract is returned as an invalid model response with
its raw text: it is never repaired, and never replaced by a demo verdict.
"""
from __future__ import annotations

import os
import threading
import time

from sentinel.eval.parse import parse_output, quote_is_verbatim
from sentinel.schema import PROMPT_VERSION, build_messages

from .indicators import extract, redactions
from .taxonomy import source_of

MAX_NEW_TOKENS = 384


class ModelUnavailable(RuntimeError):
    pass


class LiveModel:
    def __init__(self) -> None:
        self.model_id = os.environ.get("SENTINEL_MODEL") or None
        self.adapter = os.environ.get("SENTINEL_ADAPTER") or None
        self.arm = "B" if self.adapter else "A"
        self.timeout = float(os.environ.get("SENTINEL_INFER_TIMEOUT", 180))
        self.state = "not_configured" if not self.model_id else "not_loaded"
        self.error: str | None = None
        self.device: str | None = None
        self._m = self._tok = None
        self._load_lock = threading.Lock()
        self._gen_lock = threading.Lock()

    def info(self) -> dict:
        return {"state": self.state, "model": self.model_id, "adapter": bool(self.adapter), "arm": self.arm,
                "device": self.device, "error": self.error, "prompt_version": PROMPT_VERSION,
                "decoding": "greedy", "max_new_tokens": MAX_NEW_TOKENS}

    def load_async(self) -> None:
        if self.state == "not_loaded":
            threading.Thread(target=self._load, daemon=True).start()

    def _load(self) -> None:
        with self._load_lock:
            if self.state in ("ready", "loading"):
                return
            self.state = "loading"
            try:
                import torch
                import transformers
                from transformers import AutoTokenizer
                self.device = "cuda" if torch.cuda.is_available() else "cpu"
                dtype = torch.float16 if self.device == "cuda" else torch.float32
                tok = AutoTokenizer.from_pretrained(self.model_id)
                tok.padding_side = "left"
                if tok.pad_token is None:
                    tok.pad_token = tok.eos_token
                last = None
                for cls_name in ("AutoModelForCausalLM", "AutoModelForImageTextToText"):
                    try:
                        m = getattr(transformers, cls_name).from_pretrained(
                            self.model_id, dtype=dtype, device_map=self.device if self.device != "cpu" else None)
                        break
                    except (ValueError, KeyError, AttributeError) as e:
                        last = e
                else:
                    raise RuntimeError(f"could not load {self.model_id}: {last}")
                if self.adapter:
                    from peft import PeftModel
                    m = PeftModel.from_pretrained(m, self.adapter)
                m.eval()
                self._m, self._tok = m, tok
                self.state = "ready"
            except Exception as e:  # noqa: BLE001 - report any load failure to the UI instead of crashing
                self.state, self.error = "error", f"{type(e).__name__}: {e}"[:400]

    def _render(self, lines: list[str]) -> str:
        msgs = build_messages(lines)
        try:
            return self._tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
        except TypeError:
            return self._tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)

    def generate(self, lines: list[str]) -> tuple[str, float]:
        if self.state != "ready":
            raise ModelUnavailable(f"model is {self.state.replace('_', ' ')}" + (f": {self.error}" if self.error else ""))
        import torch
        result: dict = {}

        def run() -> None:
            try:
                with self._gen_lock, torch.inference_mode():
                    enc = self._tok([self._render(lines)], return_tensors="pt").to(next(self._m.parameters()).device)
                    out = self._m.generate(**enc, max_new_tokens=MAX_NEW_TOKENS, do_sample=False, temperature=None,
                                           top_p=None, top_k=None, pad_token_id=self._tok.pad_token_id)
                    result["text"] = self._tok.decode(out[0, enc["input_ids"].shape[1]:], skip_special_tokens=True)
            except Exception as e:  # noqa: BLE001
                result["error"] = f"{type(e).__name__}: {e}"[:300]

        t0 = time.time()
        th = threading.Thread(target=run, daemon=True)
        th.start()
        th.join(self.timeout)
        if th.is_alive():
            raise TimeoutError(f"model did not answer within {self.timeout:.0f} s")
        if "error" in result:
            raise ModelUnavailable(result["error"])
        return result["text"], time.time() - t0


def model_window_result(lines: list[str], raw: str, seconds: float, model: LiveModel) -> dict:
    """Shape one live model answer like a demo window result, without repairing anything."""
    t, errors = parse_output(raw, len(lines))
    valid = t is not None and not errors
    ev_lines = {e.line for e in t.evidence} if t else set()
    evidence_check = []
    if t is not None:
        for e in t.evidence:
            ok = 1 <= e.line <= len(lines) and quote_is_verbatim(e.quote, lines[e.line - 1])
            evidence_check.append({"line": e.line, "quote": e.quote, "verified": ok})
    return {
        "analyzer": f"model-{model.arm}", "mode": "model", "is_model_prediction": True, "confidence": None,
        "model": model.info(), "seconds": round(seconds, 1),
        "output": t.to_dict() if valid else None,
        "contract_valid": valid, "contract_errors": errors, "raw_output": raw,
        "evidence_check": evidence_check, "rules_fired": [],
        "lines": [{"n": i, "text": x, "source": source_of(x), "indicators": extract(x), "redactions": redactions(x),
                   "is_evidence": valid and i in ev_lines} for i, x in enumerate(lines, start=1)],
        "explanation": ([f"Model rationale: {t.rationale}"] if valid and t.rationale else [])
                       + ([] if valid else ["The model's answer did not satisfy the output contract, so no verdict is shown."]),
    }
