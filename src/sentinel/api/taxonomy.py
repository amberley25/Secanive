"""Display metadata for log sources and threat families.

`source_of` buckets a log line by its format so the UI can show source
distributions. The MITRE ATT&CK mapping is SentinelAI's own reading of each
evident template (twins.EVIDENT); it is not part of Astraea and is shown in
the UI as "SentinelAI mapping".
"""
from __future__ import annotations

import re

_SOURCES: list[tuple[str, re.Pattern]] = [
    ("EDR", re.compile(r"\bEDR-(?:ALERT|HEARTBEAT)\b|\[EDR\]")),
    ("Kubernetes audit", re.compile(r"\bK8S-AUDIT\b|\[K8S\]")),
    ("Identity / IAM", re.compile(r"\bIAM-|\"eventType\"|okta", re.I)),
    ("Azure", re.compile(r"\bAZURE-(?:AUDIT|MONITOR)\b")),
    ("AWS CloudTrail", re.compile(r"\bAWS CloudTrail\b")),
    ("GCP audit", re.compile(r"\bGCP-AUDIT\b")),
    ("Sysmon", re.compile(r"\bSysmon Event\b|\[SYSMON\]")),
    ("Windows Security", re.compile(r"\bEventID=|WMI-Activity|RegistryValueSet")),
    ("Database audit", re.compile(r"\b(?:PG|MSSQL|MYSQL)-AUDIT\b")),
    ("Network flow", re.compile(r"\bNETFLOW\b|\[DNS\]|\bDNS (?:query|\d)|\b(?:ACCEPT|DROP) (?:TCP|UDP)\b|\d+\.\d+\.\d+\.\d+:\d+ -> ")),
    ("Web access", re.compile(r"^\S+ - - \[|\"(?:GET|POST|PUT|DELETE) |\[WAF\]|\bWAF (?:ALLOW|BLOCK)")),
    ("File integrity", re.compile(r"\bFIM \w+|Hash check:")),
    ("CI/CD", re.compile(r"\[JENKINS\]")),
    ("Email", re.compile(r"^(?:Subject:|Email from:)")),
    ("Memory forensics", re.compile(r"\[VOLATILITY\]")),
    ("Linux syslog", re.compile(r"\b[\w-]+\[\d+\]:|\bsudo:|\bkernel:|^type=\w+ msg=audit")),
]


def source_of(line: str) -> str:
    for name, pat in _SOURCES:
        if pat.search(line):
            return name
    return "Other"


SOURCE_NAMES = [n for n, _ in _SOURCES] + ["Other"]

# family -> display metadata. tactic/technique: SentinelAI's ATT&CK mapping.
FAMILIES: dict[str, dict] = {
    "win_wmi_consumer": {"title": "WMI event-consumer persistence", "category": "Persistence", "source": "Windows Security",
                         "technique": "T1546.003", "technique_name": "WMI Event Subscription",
                         "decisive": "Encoded PowerShell in a WMI consumer CommandLineTemplate"},
    "win_public_svchost": {"title": "Masquerading svchost.exe", "category": "Defense evasion", "source": "Windows Security",
                           "technique": "T1036.005", "technique_name": "Match Legitimate Name or Location",
                           "decisive": "svchost.exe launched from C:\\Users\\Public"},
    "win_run_key": {"title": "Run-key persistence", "category": "Persistence", "source": "Windows Security",
                    "technique": "T1547.001", "technique_name": "Registry Run Keys",
                    "decisive": "Run key pointing at a binary in C:\\ProgramData"},
    "win_lsass_access": {"title": "LSASS handle from Temp binary", "category": "Credential access", "source": "Windows Security",
                         "technique": "T1003.001", "technique_name": "LSASS Memory",
                         "decisive": "Process in C:\\Windows\\Temp opening lsass.exe"},
    "win_temp_service": {"title": "Service installed from Temp", "category": "Persistence", "source": "Windows Security",
                         "technique": "T1543.003", "technique_name": "Windows Service",
                         "decisive": "ServiceFileName under C:\\Windows\\Temp"},
    "linux_cron_curl_bash": {"title": "Cron download-and-execute", "category": "Execution", "source": "Linux syslog",
                             "technique": "T1053.003", "technique_name": "Cron",
                             "decisive": "root cron job piping curl output into bash"},
    "linux_reverse_shell": {"title": "Bash reverse shell", "category": "Command and control", "source": "Linux syslog",
                            "technique": "T1059.004", "technique_name": "Unix Shell",
                            "decisive": "bash -i redirected to /dev/tcp"},
    "linux_b64_pipe_bash": {"title": "Base64 decode piped to bash", "category": "Defense evasion", "source": "Linux syslog",
                            "technique": "T1140", "technique_name": "Deobfuscate/Decode Files or Information",
                            "decisive": "echo <hex> | base64 -d | bash"},
    "linux_unsigned_kmod": {"title": "Unsigned kernel module from /tmp", "category": "Persistence", "source": "Linux syslog",
                            "technique": "T1547.006", "technique_name": "Kernel Modules and Extensions",
                            "decisive": "insmod of an unsigned .ko in /tmp"},
    "linux_ssh_password_odd_port": {"title": "SSH password login from attacker port", "category": "Initial access", "source": "Linux syslog",
                                    "technique": "T1078", "technique_name": "Valid Accounts",
                                    "decisive": "Password auth from a known attacker source port (4444, 1337 ...)"},
    "edr_defender_tamper": {"title": "Defender tampering", "category": "Defense evasion", "source": "EDR",
                            "technique": "T1562.001", "technique_name": "Disable or Modify Tools",
                            "decisive": "PowerShell terminating MsMpEng.exe"},
    "edr_lsass_dump": {"title": "LSASS dump with procdump", "category": "Credential access", "source": "EDR",
                       "technique": "T1003.001", "technique_name": "LSASS Memory",
                       "decisive": "procdump.exe targeting lsass.exe"},
    "edr_recon_cmd": {"title": "Discovery commands from Explorer", "category": "Discovery", "source": "EDR",
                      "technique": "T1082", "technique_name": "System Information Discovery",
                      "decisive": "whoami / net group / nltest ... flagged as suspicious process creation"},
    "k8s_list_secrets": {"title": "Default SA listing kube-system secrets", "category": "Credential access", "source": "Kubernetes audit",
                         "technique": "T1552.007", "technique_name": "Container API",
                         "decisive": "serviceAccount=default listing secrets in kube-system"},
    "iam_graph_rw_grant": {"title": "Graph Directory.ReadWrite.All grant", "category": "Privilege escalation", "source": "Identity / IAM",
                           "technique": "T1098.003", "technique_name": "Additional Cloud Roles",
                           "decisive": "App role grant of Directory.ReadWrite.All"},
    "azure_contributor_grant": {"title": "Contributor role assignment", "category": "Privilege escalation", "source": "Azure",
                                "technique": "T1098.003", "technique_name": "Additional Cloud Roles",
                                "decisive": "Role assignment of Contributor"},
    "azure_admin_secret_read": {"title": "Admin credential read from Key Vault", "category": "Credential access", "source": "Azure",
                                "technique": "T1555.006", "technique_name": "Cloud Secrets Management Stores",
                                "decisive": "Key Vault Get Secret of admin-credentials"},
}


def family_meta(family: str) -> dict:
    return {"id": family, **FAMILIES.get(family, {"title": family, "category": "Unknown", "source": "Other",
                                                   "technique": None, "technique_name": None, "decisive": None})}
