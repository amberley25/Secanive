"""Remove known shortcut artifacts from Astraea text, identically for every class.

Each transform targets one artifact measured in the audit (report section 3.3).
A transform is applied to benign and malicious lines alike: if it were applied
to one class only, it would itself become a new shortcut.
"""
from __future__ import annotations

import random
import re
from datetime import date, timedelta

TASK_PREFIX = re.compile(r"^\s*\[TASK=[^\]]*\]\s*")
PLACEHOLDER = re.compile(r"\{[A-Za-z_][A-Za-z0-9_]*\}")
MITRE = re.compile(r"\bMITRE\b|\bT\d{4}(?:\.\d{3})?\b")
NARRATIVE = re.compile(
    r"\b(malicious|unauthori[sz]ed|compromis\w*|NORMAL corporate egress|benign|attacker|suspicious activity)\b",
    re.IGNORECASE,
)
# ISO-like timestamps: 2026-03-04T10:11:12(.123)(Z|+00:00) or with a space separator
ISO_TS = re.compile(r"\b(\d{4})[-/](\d{2})[-/](\d{2})([T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?")
# 3-octet "IPs" only where an IP is clearly expected, to avoid touching version strings
IP_KEYS = r"(?:ip|src|dst|source|dest|addr|address|client|remote|from|to|host)"
IP3 = re.compile(rf"(?i)(\b{IP_KEYS}\s*[=:]?\s*)(\d{{1,3}}\.\d{{1,3}}\.\d{{1,3}})(?![\d.])")


def strip_task_prefix(s: str) -> str:
    return TASK_PREFIX.sub("", s)


def has_placeholder(s: str) -> bool:
    return bool(PLACEHOLDER.search(s))


# A trailing segment that is pure analyst prose: words only, no key=value, no
# shell/path characters. Verified on real Astraea lines (audit 2026-12-15):
# benign "Successful interactive logon", "NORMAL corporate egress";
# malicious "C2 beacon pattern", "possible exfil". Command fragments such as
# "bash &>/dev/null)" are NOT prose and are kept.
PROSE = re.compile(r"^[A-Za-z][A-Za-z0-9 ,.:;'()%-]*$")
SHELLISH = re.compile(r"[=/\\&<>$|`\"]|\.(?:exe|sh|py|ps1|dll)\b", re.IGNORECASE)


def _is_narrative(seg: str) -> bool:
    seg = seg.strip()
    if not seg:
        return True
    if seg.startswith("MITRE ") or " \u2014 " in seg or "\u2014" in seg:
        return True
    if NARRATIVE.search(seg) and not SHELLISH.search(seg):
        return True
    # multi-word prose with no log syntax
    return len(seg.split()) >= 2 and bool(PROSE.match(seg)) and not SHELLISH.search(seg)


SENTENCE = re.compile(r"^[A-Za-z][a-z]*[A-Za-z]*(?:\s+[A-Za-z][A-Za-z-]*){2,}\b")


def _is_sentence_start(seg: str) -> bool:
    """A segment that opens with three or more plain words reads as analyst prose."""
    return bool(SENTENCE.match(seg.strip()))


def strip_narrative_suffix(s: str) -> str:
    """Drop label narrative carried after ' | ' separators.

    Two passes, both applied to every class:
    1. From the first segment that opens like a sentence ("Container image
       pulled from ...", "Successful interactive logon") drop it and everything
       after it: in Astraea that is always commentary, not a log field.
    2. Then drop remaining trailing segments that are narrative (MITRE lists,
       em-dash commentary, verdict words, plain prose).
    Genuine pipe-delimited fields and shell pipelines survive.
    """
    parts = s.split(" | ")
    for i in range(1, len(parts)):
        if _is_sentence_start(parts[i]):
            parts = parts[:i]
            break
    while len(parts) > 1 and _is_narrative(parts[-1]):
        parts.pop()
    return " | ".join(parts)


class Redater:
    """Map every date onto a common range so the year carries no label signal."""

    def __init__(self, start: str, end: str, rng: random.Random):
        self.start = date.fromisoformat(start)
        self.span = (date.fromisoformat(end) - self.start).days
        self.rng = rng

    def _new_date(self) -> date:
        return self.start + timedelta(days=self.rng.randint(0, self.span))

    def __call__(self, s: str) -> str:
        d = self._new_date()  # one date per line keeps multi-timestamp lines consistent

        def sub(m: re.Match) -> str:
            sep = "-" if "-" in m.group(0)[:8] else "/"
            return f"{d.year:04d}{sep}{d.month:02d}{sep}{d.day:02d}{m.group(4) or ''}"

        return ISO_TS.sub(sub, s)


def repair_ip3(s: str, rng: random.Random) -> str:
    return IP3.sub(lambda m: f"{m.group(1)}{m.group(2)}.{rng.randint(1, 254)}", s)


def canonicalize_line(s: str, redate: Redater, rng: random.Random) -> str | None:
    """Return the canonical line, or None if the row must be dropped."""
    s = strip_task_prefix(s)
    if has_placeholder(s):
        return None
    s = strip_narrative_suffix(s)
    s = redate(s)
    s = repair_ip3(s, rng)
    s = s.strip()
    return s or None
