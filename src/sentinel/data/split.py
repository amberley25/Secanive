"""Leakage-safe splitting.

Two mechanisms:
1. Template-cluster split: lines are normalised to a signature (numbers, hex,
   IPs, emails, users -> placeholders). All lines sharing a signature go to the
   same split, so near-duplicates cannot straddle train and test.
2. Source-family holdout: whole log sources are reserved for the OOD test set.

Assignment is a hash of (seed, signature), so it is deterministic and does not
depend on row order.
"""
from __future__ import annotations

import hashlib
import re

_SUBS = [
    (re.compile(r"\b\d{4}[-/]\d{2}[-/]\d{2}[T ]?[\d:.]*(?:Z|[+-]\d{2}:?\d{2})?"), "<TS>"),
    (re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b"), "<EMAIL>"),
    (re.compile(r"\b\d{1,3}(?:\.\d{1,3}){2,3}\b"), "<IP>"),
    (re.compile(r"\b[0-9a-fA-F]{8,}\b"), "<HEX>"),
    (re.compile(r"(?i)\b(user(?:name)?|account|for|by)([=: ]+)[\w.$-]+"), r"\1\2<USER>"),
    (re.compile(r"\b(?:[\w-]+\.)+(?:com|net|org|io|ru|cn|xyz|click|top|info|local|internal)\b"), "<DOMAIN>"),
    (re.compile(r"\d+"), "0"),
    (re.compile(r"\s+"), " "),
]


def signature(line: str) -> str:
    s = line
    for pat, rep in _SUBS:
        s = pat.sub(rep, s)
    return s.strip().lower()


def _unit(seed: int, key: str) -> float:
    h = hashlib.sha256(f"{seed}:{key}".encode()).digest()
    return int.from_bytes(h[:8], "big") / 2**64


def assign_split(sig: str, seed: int, dev_frac: float, test_frac: float) -> str:
    u = _unit(seed, sig)
    if u < test_frac:
        return "test"
    if u < test_frac + dev_frac:
        return "dev"
    return "train"


def assign_row(sig: str, source: str, seed: int, dev_frac: float, test_frac: float,
               ood_sources: set[str]) -> str:
    """OOD sources are held out entirely; everything else is split by signature."""
    if source in ood_sources:
        return "test_ood"
    s = assign_split(sig, seed, dev_frac, test_frac)
    return "test_id" if s == "test" else s
