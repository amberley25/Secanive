"""Turn Astraea LOG_CLS rows into a table of canonical single log lines.

Facts from the 2026-12-15 audit that shape this module:
- Benign rows are multi-line chunks (mean ~4.6 lines); malicious rows are
  almost always one line. Labels are per row, so a line inherits its row's
  label only when that is safe: every line of a benign row is benign; a
  malicious row is used only if it has exactly one line.
- Rows near 8,000 characters are truncated; their last line is dropped.
- The same canonical text under both labels is dropped as contradictory.
"""
from __future__ import annotations

import hashlib
import random
import re

import pandas as pd

from sentinel.data.canonicalize import Redater, canonicalize_line, strip_task_prefix
from sentinel.data.split import signature

TRUNC_CHARS = 8000
_TS = re.compile(r"^\[[^\]]*\]\s*")
_KEY = re.compile(r"([A-Za-z_][\w.]*)\s*=")


def header(line: str) -> str:
    """Line format header: first one or two words after the timestamp, digits -> 0."""
    s = _TS.sub("", line.strip())
    m = re.match(r"([A-Za-z][\w-]*(?:\s+[A-Za-z][\w-]*)?)", s)
    return re.sub(r"\d+", "0", m.group(1) if m else s[:10])


def keyset(line: str) -> str:
    """Sorted set of key names in key=value fields: a proxy for the line's schema."""
    return ",".join(sorted(set(_KEY.findall(line))))


def load_log_rows(paths: list[str]) -> pd.DataFrame:
    frames = []
    for p in paths:
        df = pd.read_parquet(p)
        df = df[df["label_type"] == "log_classification"]
        frames.append(df.assign(file=p.rsplit("/", 1)[-1].replace(".parquet", "")))
    return pd.concat(frames, ignore_index=True)


def explode_lines(rows: pd.DataFrame, seed: int, redate_start: str, redate_end: str) -> tuple[pd.DataFrame, dict]:
    rng = random.Random(seed)
    redate = Redater(redate_start, redate_end, rng)
    out, stats = [], {"rows_in": len(rows), "mal_multiline_rows_dropped": 0,
                      "truncated_tail_lines_dropped": 0, "placeholder_or_empty_dropped": 0}
    for file, rid, text, mal, lt in zip(rows["file"], rows["row_id"], rows["text"],
                                        rows["is_malicious"], rows["log_type"]):
        raw = [x for x in strip_task_prefix(text).split("\n") if x.strip()]
        if mal and len(raw) != 1:
            stats["mal_multiline_rows_dropped"] += 1
            continue
        if len(text) >= TRUNC_CHARS and len(raw) > 1:
            raw = raw[:-1]
            stats["truncated_tail_lines_dropped"] += 1
        for j, x in enumerate(raw):
            c = canonicalize_line(x, redate, rng)
            if c is None:
                stats["placeholder_or_empty_dropped"] += 1
                continue
            out.append((f"{file}:{rid}:{j}", c, bool(mal), lt))
    df = pd.DataFrame(out, columns=["line_id", "text", "malicious", "log_type"])
    # contradictory duplicates, then exact duplicates
    lab = df.groupby("text")["malicious"].nunique()
    conflict = set(lab[lab > 1].index)
    stats["conflicting_texts_dropped"] = len(conflict)
    df = df[~df["text"].isin(conflict)]
    n0 = len(df)
    df = df.drop_duplicates("text").reset_index(drop=True)
    stats["exact_duplicates_dropped"] = n0 - len(df)
    df["signature"] = df["text"].map(signature)
    df["header"] = df["text"].map(header)
    df["keyset"] = df["text"].map(keyset)
    df["text_sha1"] = df["text"].map(lambda s: hashlib.sha1(s.encode()).hexdigest())
    stats["lines_out"] = len(df)
    return df, stats
