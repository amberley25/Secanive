"""Demo analyzer: transparent rules, NOT the trained model.

Two rule layers, applied per window (1-8 numbered lines):
1. Dataset rules: the 17 evident-malicious detectors from the data audit
   (sentinel.data.twins.EVIDENT), plus "redacted" forms of the same templates
   where the decisive fields were not collected -> insufficient_evidence.
   Because these rules were used to build the labels, they are near-perfect
   on SentinelAI data by construction. They are not a benchmark.
2. Generic heuristics for pasted real-world logs (encoded PowerShell, reverse
   shells, credential-dump tools ...). Hand-written, unvalidated, illustrative.

Output follows the same JSON contract as the model (sentinel.schema) and is
checked with check_contract, so the UI exercises the real output path.
Rules do not give calibrated probabilities, so confidence is always None.
"""
from __future__ import annotations

import re

from sentinel.data.twins import EVIDENT
from sentinel.schema import Evidence, Triage, check_contract

from .indicators import extract, redactions
from .taxonomy import family_meta, source_of

ANALYZER_ID = "demo-rules-v1"
REDACTED = r"<not collected>"

# Redacted skeletons of each evident template: the line format survives,
# but exactly the decisive values are "<not collected>".
INSUFFICIENT: dict[str, re.Pattern] = {k: re.compile(v) for k, v in {
    "win_wmi_consumer": rf"WMI-Activity Consumer Created: CommandLineTemplate={REDACTED}",
    "win_public_svchost": rf"EventID=4688 NewProcessName={REDACTED}",
    "win_run_key": rf"RegistryValueSet TargetObject=HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\.*Details={REDACTED}",
    "win_lsass_access": rf"ObjectName=\S*lsass\.exe .*ProcessName={REDACTED}",
    "win_temp_service": rf"ServiceFileName={REDACTED}",
    "linux_cron_curl_bash": rf"CRON\[\d+\]: \(root\) {REDACTED}",
    "linux_reverse_shell": rf"EXECVE argv={REDACTED}",
    "linux_b64_pipe_bash": rf"COMMAND=echo [0-9a-f]+ {REDACTED}",
    "linux_unsigned_kmod": rf"kernel: {REDACTED}",
    "linux_ssh_password_odd_port": rf"sshd\[\d+\]: {REDACTED} for [\w-]+ {REDACTED}",
    "edr_defender_tamper": rf"EDR-ALERT .*event={REDACTED}.*action={REDACTED}",
    "edr_lsass_dump": rf"EDR-ALERT .*rule={REDACTED} process=procdump\.exe target={REDACTED}",
    "edr_recon_cmd": rf"EDR-ALERT .*rule={REDACTED} process={REDACTED}",
    "k8s_list_secrets": rf"K8S-AUDIT .*namespace=kube-system serviceAccount={REDACTED}.*verb={REDACTED}",
    "iam_graph_rw_grant": rf"targetApp=MicrosoftGraph targetRole={REDACTED}",
    "azure_contributor_grant": rf"operationName=Create role assignment .*role={REDACTED}",
    "azure_admin_secret_read": rf"operationName=Key Vault Get Secret .*secretName={REDACTED}",
}.items()}

# Generic heuristics for logs outside the dataset. Illustrative only.
HEURISTICS: list[tuple[str, str, re.Pattern]] = [
    ("encoded_powershell", "Encoded PowerShell command", re.compile(r"powershell(?:\.exe)?\s+.*-(?:e|enc|encodedcommand)\s+[A-Za-z0-9+/=]{16,}", re.I)),
    ("reverse_shell", "Shell redirected to a network socket", re.compile(r"/dev/tcp/|nc(?:at)?\s+-e\s+/bin/(?:ba)?sh|bash -i >&", re.I)),
    ("download_exec", "Download piped straight into a shell", re.compile(r"(?:curl|wget)\s+[^|;]*\|\s*(?:ba)?sh\b", re.I)),
    ("decode_exec", "Decoded payload piped into a shell", re.compile(r"base64\s+(?:-d|--decode)\s*\|\s*(?:ba)?sh\b", re.I)),
    ("cred_dump_tool", "Credential-dumping tool or LSASS dump", re.compile(r"mimikatz|sekurlsa::|procdump(?:64)?(?:\.exe)?\s+.*lsass|comsvcs\.dll.*MiniDump", re.I)),
    ("shadow_delete", "Shadow copies deleted", re.compile(r"vssadmin(?:\.exe)?\s+delete\s+shadows|wmic\s+shadowcopy\s+delete", re.I)),
    ("defender_off", "Security tooling disabled", re.compile(r"Set-MpPreference\s+-Disable\w+\s+\$?true|DisableRealtimeMonitoring", re.I)),
]

MISSING_TEXT = "The redacted fields on the cited line (e.g. command line, target or destination)."


def _verbatim(line: str) -> str:
    return line


def analyze_window(lines: list[str]) -> dict:
    """Analyze one window of 1-8 lines and return an annotated result dict."""
    if not lines:
        raise ValueError("empty window")
    hits, partial, heur = [], [], []
    for i, line in enumerate(lines, start=1):
        for fam, det, _ in EVIDENT:
            if det.search(line):
                hits.append((i, fam, det.pattern))
                break
        else:
            for fam, pat in INSUFFICIENT.items():
                if pat.search(line):
                    partial.append((i, fam, pat.pattern))
                    break
            else:
                for hid, title, pat in HEURISTICS:
                    if pat.search(line):
                        heur.append((i, hid, title, pat.pattern))
                        break

    rules_fired = []
    if hits:
        ev = [Evidence(i, _verbatim(lines[i - 1])) for i, _, _ in hits]
        names = ", ".join(family_meta(f)["title"] for _, f, _ in hits)
        t = Triage("malicious", ev, f"Line {', '.join(str(i) for i, _, _ in hits)} shows {names}.", None)
        rules_fired = [{"line": i, "layer": "dataset", "rule": f, "pattern": p, **_fam(f)} for i, f, p in hits]
    elif heur:
        ev = [Evidence(i, lines[i - 1]) for i, *_ in heur]
        t = Triage("malicious", ev, "; ".join(f"line {i}: {title}" for i, _, title, _ in heur) + ".", None)
        rules_fired = [{"line": i, "layer": "heuristic", "rule": h, "title": title, "pattern": p} for i, h, title, p in heur]
    elif partial:
        ev = [Evidence(i, lines[i - 1]) for i, _, _ in partial]
        t = Triage("insufficient_evidence", ev,
                   f"Line {', '.join(str(i) for i, _, _ in partial)} has the format of a known attack pattern, "
                   "but the fields that would decide it were not collected.", MISSING_TEXT)
        rules_fired = [{"line": i, "layer": "dataset-redacted", "rule": f, "pattern": p, **_fam(f)} for i, f, p in partial]
    else:
        t = Triage("benign", [], "No line matches a known malicious pattern or a redacted form of one.", None)

    errors = check_contract(t, len(lines))
    return {
        "analyzer": ANALYZER_ID,
        "mode": "demo",
        "is_model_prediction": False,
        "confidence": None,
        "output": t.to_dict(),
        "contract_valid": not errors,
        "contract_errors": errors,
        "rules_fired": rules_fired,
        "lines": [
            {"n": i, "text": line, "source": source_of(line), "indicators": extract(line),
             "redactions": redactions(line),
             "is_evidence": any(e.line == i for e in t.evidence)}
            for i, line in enumerate(lines, start=1)
        ],
        "explanation": _explain(t, rules_fired),
    }


def _fam(f: str) -> dict:
    m = family_meta(f)
    return {"title": m["title"], "technique": m["technique"], "category": m["category"], "decisive": m["decisive"]}


def _explain(t: Triage, fired: list[dict]) -> list[str]:
    if t.verdict == "benign":
        return ["No dataset rule, redacted template or generic heuristic matched any line.",
                "Benign here means 'no rule fired', not 'proven safe'. The demo rules cover 17 attack templates."]
    out = []
    for r in fired:
        if r["layer"] == "dataset":
            out.append(f"Line {r['line']} matches the '{r['title']}' template ({r['technique']}): {r['decisive']}.")
        elif r["layer"] == "dataset-redacted":
            out.append(f"Line {r['line']} looks like '{r['title']}', but the decisive value ({r['decisive']}) is "
                       "<not collected>, so the demo declines to call it malicious.")
        else:
            out.append(f"Line {r['line']}: generic heuristic '{r['title']}' matched (unvalidated, illustrative).")
    return out


def split_windows(lines: list[str], size: int = 8) -> list[list[str]]:
    lines = [x.rstrip("\r") for x in lines if x.strip()]
    return [lines[i: i + size] for i in range(0, len(lines), size)]
