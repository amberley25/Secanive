import random

from sentinel.data.canonicalize import (Redater, canonicalize_line, repair_ip3,
                                        strip_narrative_suffix, strip_task_prefix)


def mk():
    rng = random.Random(0)
    return Redater("2023-01-01", "2025-06-30", rng), rng


def test_task_prefix_removed():
    assert strip_task_prefix("[TASK=LOG_CLS] sshd: ok") == "sshd: ok"


def test_placeholder_rows_dropped():
    r, rng = mk()
    assert canonicalize_line("login by {victim_user}", r, rng) is None


def test_narrative_suffix_removed_but_pipes_kept():
    s = "a=1 | b=2 | MITRE T1059.001 Command and Scripting"
    assert strip_narrative_suffix(s) == "a=1 | b=2"
    assert strip_narrative_suffix("x | NORMAL corporate egress") == "x"
    assert strip_narrative_suffix("GET /a | 200 | 512") == "GET /a | 200 | 512"


def test_no_2026_dates_survive():
    r, rng = mk()
    for _ in range(200):
        out = canonicalize_line("2026-05-03T10:00:00Z host=a evt=1 2026/01/02", r, rng)
        assert "2026" not in out
        assert "T10:00:00Z" in out


def test_ip3_repaired_only_in_ip_context():
    rng = random.Random(1)
    out = repair_ip3("src=10.0.4 version 1.2.3", rng)
    assert out.startswith("src=10.0.4.")
    assert out.endswith("version 1.2.3")
    assert repair_ip3("src=10.0.4.7", rng) == "src=10.0.4.7"


def test_applied_identically_regardless_of_class():
    # canonicalize_line takes no label argument by design
    import inspect
    assert "label" not in inspect.signature(canonicalize_line).parameters
