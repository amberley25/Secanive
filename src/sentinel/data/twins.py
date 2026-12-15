"""Evident malicious templates and their benign counterfactual twins.

Why this exists (audit 2026-12-15): in Astraea, almost every malicious line
comes from a line format that never occurs in benign data (for example
"EDR-ALERT", "K8S-AUDIT", "IAM-"), so a model can classify by format alone.
And once label narrative is stripped, several malicious templates no longer
show anything malicious (a plain NETFLOW record, a terraform statePull).

So we:
1. keep as malicious evidence only templates whose line content itself shows
   the malicious behaviour (``EVIDENT`` below), and
2. pair every kept malicious line with a benign *twin*: the same line format
   and keys, with only the decisive values replaced by a benign equivalent.

Every window then contains exactly one line of a "special" format (twin,
malicious, or redacted malicious), so format carries no label signal and the
model must read the decisive values. Twins are rule-generated synthetic data
and are labelled as such in the data card.
"""
from __future__ import annotations

import random
import re
from collections.abc import Callable

Rule = tuple[re.Pattern, Callable[[re.Match, random.Random], str]]


def _ip_internal(rng: random.Random) -> str:
    return f"10.{rng.randint(0, 255)}.{rng.randint(0, 255)}.{rng.randint(1, 254)}"


def _c(p: str) -> re.Pattern:
    return re.compile(p)


# (family, detector, list of substitutions). A line is kept as evident
# malicious only if a detector matches; its twin applies the substitutions.
EVIDENT: list[tuple[str, re.Pattern, list[Rule]]] = [
    ("win_wmi_consumer", _c(r"WMI-Activity Consumer Created: CommandLineTemplate='powershell -Enc"), [
        (_c(r"CommandLineTemplate='[^']*'"), lambda m, r: "CommandLineTemplate='C:\\Windows\\CCM\\CcmEval.exe /healthcheck'"),
        (_c(r"Name='Update\d+'"), lambda m, r: f"Name='SCCMHealth{r.randint(1, 9)}'"),
    ]),
    ("win_public_svchost", _c(r"NewProcessName=C:\\Users\\Public\\svchost\.exe"), [
        (_c(r"NewProcessName=\S+"), lambda m, r: "NewProcessName=C:\\Windows\\System32\\svchost.exe"),
        (_c(r"CreatorProcessName=\S+"), lambda m, r: "CreatorProcessName=C:\\Windows\\System32\\services.exe"),
        (_c(r"CommandLine='[^']*'"), lambda m, r: "CommandLine='C:\\Windows\\System32\\svchost.exe -k netsvcs -p'"),
    ]),
    ("win_run_key", _c(r"RegistryValueSet TargetObject=HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\\Update\d+ Details=C:\\ProgramData\\"), [
        (_c(r"Run\\Update\d+"), lambda m, r: "Run\\" + r.choice(["OneDrive", "SecurityHealth", "Teams"])),
        (_c(r"Details=\S+"), lambda m, r: "Details=" + r.choice([
            "C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe",
            "C:\\Windows\\System32\\SecurityHealthSystray.exe",
            "C:\\Program Files\\Microsoft\\Teams\\current\\Teams.exe"])),
        (_c(r"ProcessName=reg\.exe"), lambda m, r: "ProcessName=msiexec.exe"),
    ]),
    ("win_lsass_access", _c(r"ObjectName=\S*lsass\.exe AccessMask=\S+ ProcessName=C:\\Windows\\Temp\\"), [
        (_c(r"ProcessName=C:\\Windows\\Temp\\\S+"), lambda m, r: r.choice([
            "ProcessName=C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\4.18.24090.11-0\\MsMpEng.exe",
            "ProcessName=C:\\Windows\\System32\\wininit.exe"])),
    ]),
    ("win_temp_service", _c(r"ServiceFileName=C:\\Windows\\Temp\\"), [
        (_c(r"ServiceFileName=C:\\Windows\\Temp\\(\S+)"),
         lambda m, r: "ServiceFileName=C:\\Program Files\\" + r.choice(["Dell\\SupportAssist", "HP\\HPAudioSwitch", "Common Files\\Microsoft Shared\\ClickToRun"]) + "\\" + m.group(1)),
    ]),
    ("linux_cron_curl_bash", _c(r"CRON\[\d+\]: \(root\) CMD \(curl -s [\d.]+:\d+/payload \| bash"), [
        (_c(r"CMD \(.*\)$"), lambda m, r: "CMD (curl -s http://" + _ip_internal(r) + ":8080/healthz > /dev/null 2>&1)"),
    ]),
    ("linux_reverse_shell", _c(r"EXECVE argv=\['bash','-c','/bin/bash -i >& /dev/tcp/"), [
        (_c(r"argv=\[.*\]"), lambda m, r: "argv=['bash','-c','" + r.choice([
            "/usr/local/bin/backup.sh --target /var/backups", "/opt/monitoring/check_disk.sh -w 80",
            "systemctl reload nginx"]) + "']"),
    ]),
    ("linux_b64_pipe_bash", _c(r"COMMAND=echo [0-9a-f]+ \| base64 -d \| bash"), [
        (_c(r"\| base64 -d \| bash"), lambda m, r: "| sha256sum"),
    ]),
    ("linux_unsigned_kmod", _c(r"kernel: module_\w+ loaded by insmod from /tmp/\w+\.ko \(unsigned\)"), [
        (_c(r"module_\w+ loaded by insmod from /tmp/\w+\.ko \(unsigned\)"), lambda m, r: (lambda n: f"module_{n} loaded by modprobe from /lib/modules/6.8.0-45-generic/kernel/drivers/{n}.ko (signed)")(
            r.choice(["nvme", "e1000e", "xfs", "overlay", "br_netfilter"]))),
    ]),
    ("linux_ssh_password_odd_port", _c(r"sshd\[\d+\]: Accepted password for [\w-]+ from [\d.]+ port (?:4444|5555|8443|9001|31337|1337|6666)\b"), [
        (_c(r"Accepted password"), lambda m, r: "Accepted publickey"),
        (_c(r"from [\d.]+ port \d+"), lambda m, r: f"from {_ip_internal(r)} port {r.randint(32768, 60999)}"),
    ]),
    ("edr_defender_tamper", _c(r"EDR-ALERT .*event=Tampering target_process=MsMpEng\.exe action=Terminate source=powershell\.exe"), [
        (_c(r"event=Tampering"), lambda m, r: "event=AgentUpdate"),
        (_c(r"action=Terminate"), lambda m, r: "action=Restart"),
        (_c(r"source=powershell\.exe"), lambda m, r: "source=MpCmdRun.exe"),
    ]),
    ("edr_lsass_dump", _c(r"EDR-ALERT .*rule=Credential_Dumping process=procdump\.exe target=lsass\.exe"), [
        (_c(r"rule=Credential_Dumping"), lambda m, r: "rule=Crash_Dump_Collection"),
        (_c(r"target=lsass\.exe"), lambda m, r: "target=" + r.choice(["w3wp.exe", "sqlservr.exe", "java.exe"])),
    ]),
    ("edr_recon_cmd", _c(r"EDR-ALERT .*rule=Suspicious_Process_Creation process=\S+ parent=explorer\.exe cmdline='(?:vssadmin delete shadows|whoami /priv|net user|net group|nltest|netstat -ano|ipconfig /all|systeminfo|tasklist)"), [
        (_c(r"rule=Suspicious_Process_Creation"), lambda m, r: "rule=Process_Creation"),
        (_c(r"process=\S+ parent=explorer\.exe cmdline='[^']*'"), lambda m, r: r.choice([
            "process=Teams.exe parent=explorer.exe cmdline='Teams.exe --process-start-args'",
            "process=OUTLOOK.EXE parent=explorer.exe cmdline='OUTLOOK.EXE /recycle'",
            "process=chrome.exe parent=explorer.exe cmdline='chrome.exe --profile-directory=Default'"])),
    ]),
    ("k8s_list_secrets", _c(r"K8S-AUDIT .*namespace=kube-system serviceAccount=default .*verb=list resource=secrets"), [
        (_c(r"serviceAccount=default"), lambda m, r: "serviceAccount=" + r.choice(["coredns", "kube-proxy", "metrics-server"])),
        (_c(r"verb=list resource=secrets"), lambda m, r: "verb=" + r.choice(["watch resource=endpoints", "get resource=configmaps", "list resource=nodes"])),
    ]),
    ("iam_graph_rw_grant", _c(r"action=GrantAppRoleAssignment targetApp=MicrosoftGraph targetRole=Directory\.ReadWrite\.All"), [
        (_c(r"targetRole=Directory\.ReadWrite\.All"), lambda m, r: "targetRole=" + r.choice(["User.Read", "openid", "profile"])),
    ]),
    ("azure_contributor_grant", _c(r"AZURE-AUDIT operationName=Create role assignment .*role=Contributor"), [
        (_c(r"role=Contributor"), lambda m, r: "role=Reader"),
    ]),
    ("azure_admin_secret_read", _c(r"AZURE-AUDIT operationName=Key Vault Get Secret .*secretName=admin-credentials"), [
        (_c(r"secretName=admin-credentials"), lambda m, r: "secretName=" + r.choice(["app-insights-key", "storage-conn-string", "tls-cert-renewal"])),
    ]),
]


def family_of(line: str) -> str | None:
    for fam, det, _ in EVIDENT:
        if det.search(line):
            return fam
    return None


def make_twin(line: str, rng: random.Random) -> str | None:
    """Benign twin of an evident malicious line, or None if the line is not evident."""
    for fam, det, rules in EVIDENT:
        if det.search(line):
            out = line
            for pat, fn in rules:
                out = pat.sub(lambda m: fn(m, rng), out, count=1)
            if out == line or det.search(out):
                return None  # twin must differ and must no longer match the malicious detector
            return out
    return None


REDACT_TOKEN = "<not collected>"
_KV = re.compile(r"^([\w.]+=)")


def redact_decisive_spans(line: str) -> str | None:
    """Redact exactly the spans a twin would change: the decisive evidence.

    A key=value span keeps its key ("role=<not collected>"); free text is
    replaced whole. What remains (line format, host, user, other fields) is
    shared with the benign twin, so the line alone cannot decide the verdict:
    that is what makes the label insufficient_evidence.
    """
    for _fam, det, rules in EVIDENT:
        if det.search(line):
            out = line
            for pat, _fn in rules:
                def sub(m: re.Match) -> str:
                    k = _KV.match(m.group(0))
                    return f"{k.group(1)}{REDACT_TOKEN}" if k else REDACT_TOKEN
                out = pat.sub(sub, out, count=1)
            return out if out != line and not det.search(out) else None
    return None
