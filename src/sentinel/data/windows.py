"""Build multi-line windows with ground-truth evidence by construction.

benign                 : k benign lines
malicious              : k-1 benign lines + 1 malicious line at a random position
insufficient_evidence  : k-1 benign lines + 1 malicious line whose decisive
                         fields are redacted

Controls against new shortcuts introduced by construction:
- k is drawn from the same distribution for every class.
- The evidence position is uniform over the window.
- Redaction tokens also appear (on non-decisive fields) in a share of benign and
  malicious windows, so the token alone does not reveal the class.

Caveat (documented in the data card): redaction-based insufficient evidence is a
proxy for real analyst ambiguity, not a measurement of it.
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass, field

REDACT_TOKEN = "<not collected>"

# Field names whose values usually decide a verdict. TO VERIFY against real lines.
DECISIVE_KEYS = [
    "CommandLine", "command", "cmd", "cmdline", "Image", "ParentImage", "process",
    "url", "uri", "query", "QueryName", "TargetFilename", "ScriptBlockText",
    "eventName", "action", "operation", "dest", "destination", "dst", "DestinationIp",
]
# Field names that rarely decide a verdict; used for decoy redactions.
NONDECISIVE_KEYS = ["pid", "ProcessId", "port", "src_port", "session", "SessionId",
                    "request_id", "requestId", "thread", "tid", "bytes", "duration"]


def _kv_pattern(keys: list[str]) -> re.Pattern:
    alt = "|".join(re.escape(k) for k in keys)
    # key=value | key: value | "key": "value" ; value up to whitespace/comma/closing quote
    return re.compile(rf"""(?P<k>["']?(?:{alt})["']?\s*[=:]\s*)(?P<v>"[^"]*"|'[^']*'|[^\s,;}}]+)""")


_DECISIVE = _kv_pattern(DECISIVE_KEYS)
_NONDECISIVE = _kv_pattern(NONDECISIVE_KEYS)


def _redact(line: str, pat: re.Pattern) -> str | None:
    new, n = pat.subn(lambda m: f"{m.group('k')}{REDACT_TOKEN}", line)
    return new if n else None


def redact_decisive(line: str) -> str | None:
    """Redact decisive fields. None if the line has no recognised decisive field."""
    return _redact(line, _DECISIVE)


def redact_decoy(line: str) -> str | None:
    return _redact(line, _NONDECISIVE)


@dataclass
class Window:
    window_id: str
    lines: list[str]
    verdict: str
    evidence_lines: list[int] = field(default_factory=list)  # 1-based
    source: str = ""
    malicious_line_id: str | None = None  # provenance for leakage checks
    benign_line_ids: list[str] = field(default_factory=list)


def build_windows(benign: list[tuple[str, str]], malicious: list[tuple[str, str]],
                  n: int, class_mix: dict[str, float], k_min: int, k_max: int,
                  decoy_rate: float, rng: random.Random, prefix: str, source: str = "") -> list[Window]:
    """benign / malicious: lists of (line_id, text) from ONE split only.

    Malicious lines are used at most once per split (sampling without
    replacement) to avoid duplicate evidence lines inside a split.
    """
    counts = {c: round(n * p) for c, p in class_mix.items()}
    counts["benign"] += n - sum(counts.values())
    mal_pool = malicious[:]
    rng.shuffle(mal_pool)
    out: list[Window] = []

    def take_mal(need_redactable: bool) -> tuple[str, str, str] | None:
        while mal_pool:
            lid, txt = mal_pool.pop()
            if not need_redactable:
                return lid, txt, txt
            red = redact_decisive(txt)
            if red is not None:
                return lid, txt, red
        return None

    plan = [c for c, m in counts.items() for _ in range(m)]
    rng.shuffle(plan)
    for i, verdict in enumerate(plan):
        k = rng.randint(k_min, k_max)
        chosen = rng.sample(benign, k if verdict == "benign" else k - 1)
        lines = [t for _, t in chosen]
        w = Window(window_id=f"{prefix}-{i:05d}", lines=lines, verdict=verdict, source=source,
                   benign_line_ids=[lid for lid, _ in chosen])
        if verdict != "benign":
            got = take_mal(need_redactable=(verdict == "insufficient_evidence"))
            if got is None:
                continue  # pool exhausted; caller checks final counts
            lid, _orig, shown = got
            pos = rng.randint(0, len(lines))
            lines.insert(pos, shown)
            w.evidence_lines = [pos + 1]
            w.malicious_line_id = lid
        # decoys go into every class (incl. insufficient, on a non-evidence line)
        if rng.random() < decoy_rate:
            cands = [j for j in range(len(lines)) if (j + 1) not in w.evidence_lines]
            rng.shuffle(cands)
            for j in cands:
                red = redact_decoy(lines[j])
                if red is not None:
                    lines[j] = red
                    break
        out.append(w)
    return out
