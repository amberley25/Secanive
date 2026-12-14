"""Verification gate for Adaption-refined rows (arm C).

Adaption may rephrase prompts and generate new completions. A refined row is
kept only if it still agrees with construction ground truth. The rejection
counts are reported as a result in their own right.
"""
from __future__ import annotations

from collections import Counter

from sentinel.data.windows import Window
from sentinel.eval.parse import parse_output, quote_is_verbatim
from sentinel.schema import format_logs


def verify_row(w: Window, refined_context: str, refined_completion: str) -> list[str]:
    """Return rejection reasons (empty list = accept)."""
    reasons = []
    if refined_context.strip() != format_logs(w.lines).strip():
        reasons.append("context_changed")
    t, errs = parse_output(refined_completion, len(w.lines))
    if t is None:
        return reasons + ["unparseable"]
    if errs:
        reasons.append("contract")
    if t.verdict != w.verdict:
        reasons.append("verdict_mismatch")
    if sorted({e.line for e in t.evidence}) != sorted(w.evidence_lines):
        reasons.append("evidence_mismatch")
    for e in t.evidence:
        if 1 <= e.line <= len(w.lines) and not quote_is_verbatim(e.quote, w.lines[e.line - 1]):
            reasons.append("quote_not_verbatim")
            break
    return reasons


def gate(rows: list[tuple[Window, str, str]]) -> tuple[list[int], Counter]:
    """Return indices of accepted rows and a Counter of rejection reasons."""
    keep, why = [], Counter()
    for i, (w, ctx, comp) in enumerate(rows):
        r = verify_row(w, ctx, comp)
        if r:
            why.update(r)
        else:
            keep.append(i)
    why["accepted"] = len(keep)
    why["total"] = len(rows)
    return keep, why
