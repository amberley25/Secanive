"""Robust parsing of model output. Anything unparseable is a failure, never skipped."""
from __future__ import annotations

import json
import re

from sentinel.schema import Evidence, Triage, check_contract

_THINK = re.compile(r"<think>.*?</think>", re.DOTALL)
_FENCE = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL)


def _first_json_object(s: str) -> str | None:
    """Return the first balanced {...} substring, respecting strings."""
    start = s.find("{")
    while start != -1:
        depth, in_str, esc = 0, False, False
        for i in range(start, len(s)):
            c = s[i]
            if in_str:
                if esc:
                    esc = False
                elif c == "\\":
                    esc = True
                elif c == '"':
                    in_str = False
            elif c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    return s[start : i + 1]
        start = s.find("{", start + 1)
    return None


def parse_output(text: str, n_lines: int, lines: list[str] | None = None) -> tuple[Triage | None, list[str]]:
    """Parse raw generation into a Triage.

    Returns (triage or None, errors). A non-empty error list means the output
    counts as invalid JSON / invalid contract for the JSON-validity metric.
    Quote verbatim-ness is NOT an error here; it is scored separately as
    quote validity so that hallucinated quotes are measured, not hidden.
    """
    text = _THINK.sub("", text).strip()
    m = _FENCE.search(text)
    if m:
        text = m.group(1)
    blob = _first_json_object(text)
    if blob is None:
        return None, ["no JSON object found"]
    try:
        obj = json.loads(blob)
    except json.JSONDecodeError as e:
        return None, [f"json decode: {e.msg}"]
    if not isinstance(obj, dict):
        return None, ["top-level JSON is not an object"]
    try:
        ev = [Evidence(line=int(e["line"]), quote=str(e["quote"])) for e in obj.get("evidence") or []]
    except (KeyError, TypeError, ValueError):
        return None, ["malformed evidence list"]
    t = Triage(
        verdict=str(obj.get("verdict", "")),
        evidence=ev,
        rationale=str(obj.get("rationale") or ""),
        missing_evidence=obj.get("missing_evidence") or None,
    )
    return t, check_contract(t, n_lines)


def quote_is_verbatim(quote: str, line_text: str) -> bool:
    return bool(quote.strip()) and quote.strip() in line_text
