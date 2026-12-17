"""Indicator extraction for the Evidence Explorer and the demo analyzer (regex only)."""
from __future__ import annotations

import ipaddress
import re

_PATTERNS: dict[str, re.Pattern] = {
    "ipv4": re.compile(r"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])"),
    "email": re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"),
    "sha256": re.compile(r"\b[a-fA-F0-9]{64}\b"),
    "md5": re.compile(r"(?<=MD5=)[a-fA-F0-9]{32}\b"),
    "windows_path": re.compile(r"[A-Za-z]:\\[^\s'\"]+"),
    "unix_path": re.compile(r"(?<![\w/:])/(?:etc|tmp|var|usr|opt|home|dev|lib|bin|root)(?:/[\w.\-]+)+"),
    "process": re.compile(r"\b[\w-]+\.exe\b", re.I),
    "user": re.compile(r"\b(?:User|user|actor|caller|serviceAccount)=([^\s,;<][^\s,;]*)"),
    "event_id": re.compile(r"\bEventID=(\d+)"),
    "port": re.compile(r"\b(?:port|dport|sport)[= ](\d{1,5})\b"),
    "mitre_technique": re.compile(r"\bT\d{4}(?:\.\d{3})?\b"),
}

REDACTION = "<not collected>"


def _valid_ip(s: str) -> bool:
    try:
        ipaddress.ip_address(s)
        return True
    except ValueError:
        return False


def extract(line: str) -> list[dict]:
    """Return [{type, value, start, end, internal?}] for one line, de-duplicated."""
    out, seen = [], set()
    for kind, pat in _PATTERNS.items():
        for m in pat.finditer(line):
            grp = 1 if pat.groups else 0
            val, s, e = m.group(grp), m.start(grp), m.end(grp)
            if not val or REDACTION in val or (kind, val) in seen:
                continue
            if kind == "ipv4" and not _valid_ip(val):
                continue
            seen.add((kind, val))
            item = {"type": kind, "value": val, "start": s, "end": e}
            if kind == "ipv4":
                item["internal"] = ipaddress.ip_address(val).is_private
            out.append(item)
    return out


def redactions(line: str) -> list[dict]:
    """Fields that were not collected: key name when the redaction is key=value."""
    out = []
    for m in re.finditer(re.escape(REDACTION), line):
        k = re.search(r"([\w.]+)=$", line[: m.start()])
        out.append({"field": k.group(1) if k else None, "start": m.start(), "end": m.end()})
    return out
