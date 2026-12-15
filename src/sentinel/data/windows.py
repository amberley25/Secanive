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

# Field names whose values usually decide a verdict. Extended 2026-12-15 after
# inspecting real Astraea malicious lines (Windows, Linux audit, EDR, cloud,
# IAM, Kubernetes, CI/CD, netflow).
DECISIVE_KEYS = [
    "CommandLine", "command", "cmd", "cmdline", "argv", "Image", "ParentImage", "process",
    "NewProcessName", "CreatorProcessName", "ServiceFileName", "ServiceName", "TargetFilename",
    "ScriptBlockText", "url", "uri", "query", "QueryName", "statement",
    "eventName", "action", "operation", "methodName", "verb", "resource", "rule", "target",
    "targetApp", "targetRole", "requestParameters.userName", "image", "dest", "destination",
    "dst", "dstHost", "DestinationIp", "dport",
]
# Field names that rarely decide a verdict; used for decoy redactions. Extended
# so that decoys are available in every log family, not just a few.
NONDECISIVE_KEYS = [
    "pid", "ProcessId", "port", "src_port", "sport", "session", "SessionId", "request_id",
    "requestId", "thread", "tid", "bytes", "packets", "duration", "Duration", "region",
    "agent_version", "cpu_usage", "mem_usage", "policy_version", "Workstation", "LogonProcess",
    "StartType", "rows", "rows_affected", "readOnly", "errorCode", "userAgent", "user_agent",
    "TokenElevationType", "responseStatus", "status", "Status", "proto", "namespace", "cluster",
]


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


@dataclass
class Special:
    """One evident malicious line with its benign twin and its redacted form."""
    line_id: str
    family: str
    malicious: str
    twin: str
    redacted: str


def build_paired_windows(benign: list[tuple[str, str]], specials: list[Special], n: int,
                         class_mix: dict[str, float], k_min: int, k_max: int, decoy_rate: float,
                         rng: random.Random, prefix: str) -> list[Window]:
    """Every window holds exactly one 'special' line at a uniform position:

    benign                -> the benign twin of an evident malicious line
    malicious             -> the evident malicious line
    insufficient_evidence -> the malicious line with its decisive spans redacted

    so line format and position carry no label signal. Malicious/insufficient
    windows draw specials without replacement from one pool, benign windows from
    a second independent shuffle, so a malicious line and its own twin can both
    appear in a split (counterfactual pairs), but never in the same window.
    """
    counts = {c: round(n * p) for c, p in class_mix.items()}
    counts["benign"] += n - sum(counts.values())
    pos_pool = specials[:]
    rng.shuffle(pos_pool)
    twin_pool = specials[:]
    rng.shuffle(twin_pool)
    plan = [c for c, m in counts.items() for _ in range(m)]
    rng.shuffle(plan)
    out: list[Window] = []
    for i, verdict in enumerate(plan):
        pool = twin_pool if verdict == "benign" else pos_pool
        if not pool:
            continue
        sp = pool.pop()
        k = rng.randint(k_min, k_max)
        chosen = rng.sample(benign, k - 1)
        lines = [t for _, t in chosen]
        shown = {"benign": sp.twin, "malicious": sp.malicious, "insufficient_evidence": sp.redacted}[verdict]
        pos = rng.randint(0, len(lines))
        lines.insert(pos, shown)
        w = Window(window_id=f"{prefix}-{i:05d}", lines=lines, verdict=verdict, source=sp.family,
                   benign_line_ids=[lid for lid, _ in chosen], malicious_line_id=sp.line_id)
        if verdict != "benign":
            w.evidence_lines = [pos + 1]
        if rng.random() < decoy_rate:
            cands = [j for j in range(len(lines)) if j != pos]
            rng.shuffle(cands)
            for j in cands:
                red = redact_decoy(lines[j])
                if red is not None:
                    lines[j] = red
                    break
        out.append(w)
    return out
