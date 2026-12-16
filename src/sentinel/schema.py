"""Single source of truth for the prompt and the output contract.

Every arm (base, standard SFT, Adaption-refined SFT) uses exactly this prompt,
so differences in results cannot come from prompt differences.
"""
from __future__ import annotations

from dataclasses import dataclass, field

VERDICTS = ("malicious", "benign", "insufficient_evidence")

SYSTEM_PROMPT = (
    "You are a defensive security log triage assistant. "
    "Use only the numbered log lines provided."
)

# v1: the prompt stored in the `messages` field of data/frozen/*.jsonl (built 2026-12-15).
# Kept only so scripts/02_build_splits.py still rebuilds the frozen files byte-identically.
USER_TEMPLATE_V1 = (
    "Classify the window. Cite evidence by line number and exact quote.\n"
    "If the lines do not contain enough evidence to decide, answer insufficient_evidence.\n"
    "<logs>\n{logs}\n</logs>\n"
    "Respond with JSON only."
)

# v2 (approved by Amber 2026-12-16): v1 plus the explicit output format and allowed verdicts.
# Every arm (A, B, C) is trained and evaluated with v2, built from each window's `lines`.
OUTPUT_FORMAT = (
    "Output format: one JSON object with exactly these keys:\n"
    '{{"verdict": "malicious" | "benign" | "insufficient_evidence", '
    '"evidence": [{{"line": <line number as an integer>, "quote": "<text copied exactly from that line>"}}], '
    '"rationale": "<one or two sentences>", '
    '"missing_evidence": "<what information is missing>" or null}}\n'
    "Rules: benign cites no evidence. malicious and insufficient_evidence cite the decisive line. "
    "missing_evidence is null unless the verdict is insufficient_evidence."
)

USER_TEMPLATE = (
    "Classify the window. Cite evidence by line number and exact quote.\n"
    "If the lines do not contain enough evidence to decide, answer insufficient_evidence.\n"
    "<logs>\n{logs}\n</logs>\n"
    + OUTPUT_FORMAT + "\n"
    "Respond with JSON only."
)

PROMPT_VERSION = "v2"
TEMPLATES = {"v1": USER_TEMPLATE_V1, "v2": USER_TEMPLATE}


def format_logs(lines: list[str]) -> str:
    """Number lines L1..Ln. Line numbers are 1-based in the prompt and in targets."""
    return "\n".join(f"L{i}: {line}" for i, line in enumerate(lines, start=1))


def build_messages(lines: list[str], version: str = PROMPT_VERSION) -> list[dict]:
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": TEMPLATES[version].format(logs=format_logs(lines))},
    ]


@dataclass
class Evidence:
    line: int
    quote: str


@dataclass
class Triage:
    verdict: str
    evidence: list[Evidence] = field(default_factory=list)
    rationale: str = ""
    missing_evidence: str | None = None

    def to_dict(self) -> dict:
        # verdict first: makes partial generations easier to parse
        return {
            "verdict": self.verdict,
            "evidence": [{"line": e.line, "quote": e.quote} for e in self.evidence],
            "rationale": self.rationale,
            "missing_evidence": self.missing_evidence,
        }


def check_contract(t: Triage, n_lines: int) -> list[str]:
    """Return a list of contract violations (empty list = valid)."""
    errs: list[str] = []
    if t.verdict not in VERDICTS:
        errs.append(f"unknown verdict {t.verdict!r}")
    if t.verdict == "benign" and t.evidence:
        errs.append("benign must cite no evidence")
    if t.verdict in ("malicious", "insufficient_evidence") and not t.evidence:
        errs.append(f"{t.verdict} must cite evidence")
    for e in t.evidence:
        if not (1 <= e.line <= n_lines):
            errs.append(f"evidence line {e.line} out of range 1..{n_lines}")
    if t.verdict == "insufficient_evidence" and not t.missing_evidence:
        errs.append("insufficient_evidence must state missing_evidence")
    if t.verdict != "insufficient_evidence" and t.missing_evidence:
        errs.append("missing_evidence only allowed for insufficient_evidence")
    return errs
