# SentinelAI — Research & Architecture Report (v1, 13 Dec 2026)

Status: **proposal, awaiting approval**. Nothing has been trained, and no Adaption credits have been spent.
Evidence levels used below: **[measured]** = I computed it from the downloaded files; **[card]** = the dataset card says so but I have not checked it; **[source]** = from a cited web page; **[proposal]** = my design choice.

---

## 0. Executive summary

1. **Astraea cannot be used as the benchmark as published.** On its official `val` log-classification split, a single hand-written rule ("the row is one line long") reaches **F1 = 1.000**, and so does "the row contains a 2026 timestamp or a `MITRE T####` string" [measured]. Any model score on that split measures shortcut detection, not threat detection.
2. **Astraea is still useful as a raw pool**, provided we first canonicalise it to remove the artifacts. That makes the project's central question sharper: *does Adaption data refinement improve grounded, abstaining log triage once shortcuts are removed and data size is matched?*
3. **Proposed USP:** a shortcut-audited, evidence-verifiable evaluation. Every test window has **line-level ground-truth evidence by construction**, plus a principled `insufficient_evidence` class, and we test across held-out log sources. We then run a controlled comparison: base model vs standard SFT vs Adaption-refined SFT.
4. **Base model:** `Qwen/Qwen3.5-0.8B` (Apache-2.0, in Adaption's registry, LoRA). If time allows, replicate on `meta-llama/Llama-3.2-3B-Instruct`.
5. **Timeline is tight.** The deadline is Dec 17, roughly 12–16 working hours from now. The plan below has an explicit cut list.

---

## 1. Research overview

### 1.1 Problem framing
SOC analysts triage heterogeneous telemetry (Windows events, syslog, cloud audit, IAM, EDR, network). For a compact model to be useful there, it must do three things:
(a) classify a window of events, (b) point to the **specific input lines** that justify the verdict, and (c) **decline to commit** when the window does not contain enough evidence. Requirements (b) and (c) are where existing work is thinnest.

### 1.2 Related work found (search depth: a handful of targeted web searches; not a systematic review)

| Work | What it does | Relevance / gap vs SentinelAI |
|---|---|---|
| OpenSOC-AI (arXiv 2604.26217) [source] | LoRA on TinyLlama-1.1B for threat classification, ATT&CK mapping and severity; 450 train / 50 test examples | Closest "compact SOC model". The test set is tiny, and there is no evidence grounding or abstention evaluation. |
| Multi-source log ATT&CK SLM paper (arXiv 2606.18190) [source, snippet only] | 870 sessions with per-entry ATT&CK labels; LoRA on Qwen2.5-1.5B, Llama-3.2-3B, Phi-4-Mini | Multi-source and compact, so the most similar work. I only read a search snippet, so I need to read the full paper before claiming any difference. |
| ThreatQwen-1.7B-Detect [source] | QLoRA on Sigma/Elastic detection rules, runs locally | Learns from detection-rule data, not log evidence; no abstention. |
| SLM / SRLM log severity benchmark (arXiv 2601.07790) [source] | Benchmarks small models on system-log severity | Not security-attack specific. |
| MDPI 2025 (cybersecurity 5/3/55) [source] | Local LLMs for normal/anomalous logs with explanations, compared with XGBoost etc. | Explanations are generated but not checked against ground-truth evidence. |
| AuditBench (arXiv 2606.10281) [source] | Frontier LLMs on alert triage / audit-log investigation, including explanation quality | Evaluates frontier models, not compact fine-tuning or data refinement. |
| Risk certification for ATT&CK triage (arXiv 2608.12444) [source] | Selective prediction / deferral wrapper around LLM IDS pipelines | Closest on abstention. Abstention is a post-hoc wrapper there, not a learned output class. |
| Conflict-aware evidence verification (arXiv 2610.41191) [source] | Evidence channels for LLM cyber investigation; CIC-IDS2017 | Similar spirit on evidence; different task (flow data, agentic). |
| CyberLLMInstruct (arXiv 2503.09334) [source] | 54,928 instruction pairs; shows fine-tuning degrades safety | Relevant as a safety caution: fine-tuning on security data can reduce safety resilience. |
| Shortcut learning literature (Du et al. 2208.11857; EMNLP 2024 Shortcut Suite; 2310.16228) [source] | LLMs latch onto spurious label correlations | Provides the method. I found no shortcut audit of synthetic *security log* datasets. |

### 1.3 Key insight
These searches turned up no work that combines (i) a shortcut audit of a public synthetic security log dataset, (ii) line-level ground-truth evidence scoring, (iii) a learned `insufficient_evidence` verdict, and (iv) a controlled test of LLM-based data refinement under size-matched conditions. **This is "not found in a limited search", not a novelty claim.** Before we publish, I will read 2606.18190 and 2608.12444 in full and do one more literature pass.

---

## 2. Competitor comparison (positioning)

| Dimension | Typical prior work | SentinelAI (proposed) |
|---|---|---|
| Model size | 1–8B LoRA | 0.8B (+3B replication) |
| Data | Single dataset, random split | Canonicalised synthetic pool, template-cluster split, held-out log *sources* |
| Shortcut control | Rarely reported | Rule-baseline audit is a pass/fail gate on every test set |
| Explanation | Free text, judged by LLM or not judged | Line IDs + verbatim quotes, scored against construction ground truth |
| Uncertainty | Confidence/deferral wrappers | Explicit `insufficient_evidence` class with constructed ground truth |
| Data refinement claim | Usually not controlled | Size-matched, same trainer, same hyperparameters, label-verified refinement |
| Synthetic vs real | Often blurred | Labelled explicitly in every table |

---

## 3. Astraea Unified Threat Dataset — audit

### 3.1 Facts
- Licence: **Apache-2.0** [card, HF metadata]. Ungated. Created 2026-05-29 by `auren-research`, a 2026 HF org with ~11 datasets and models. 178 downloads at time of check. **No paper, no generator code, no datasheet** [measured from HF API].
- Splits [measured]: train 220,295; val 31,843; test 20,000. These match the card.
- Provenance [measured]: **train/val are synthetic except 1 row** (`public_network_intrusion`). **Test is 100% `public_phishing`** ("seven-phishing-email-datasets"). That is real-world email, but **modified**: 83–85% of test emails contain rewritten addresses (`noreply_####@<random-domain>`). I could not verify the licence of the upstream phishing collection.

### 3.2 Label structure problems [measured]
| Issue | Evidence |
|---|---|
| Auxiliary tasks are single-class | `ioc_extraction`, `mitre_classification`, `attack_chain` and **`phishing_detection` in train are 100% malicious**. There are 0 benign phishing training rows, so the phishing task cannot be learned from train. |
| Headline "44.2% malicious" is misleading for log triage | Train LOG_CLS is 4.3% malicious (5,448/126,805); val LOG_CLS is 19.1% (4,672/24,405). |
| Val is a different domain | Train LOG_CLS log types: windows/linux/cloud/db/edr/iam/k8s… Val: netflow, ci_cd, http, firewall, dns. **Zero log-type overlap.** That is useful as an OOD set but not as validation. |
| Low template diversity in malicious class | Train malicious: only 2,956 unique texts out of 5,448 after digit/hex normalisation, so near-duplicates are common. |
| Questionable labels | e.g. a single `sshd: Accepted password for ansible from <ip> port 8080` labelled malicious / C2 / T1071. Benign rows contain suspicious-looking content such as `List Storage Account Keys` and `.click`/`.ru` sender domains. |
| Generator artifacts | Unfilled template placeholders such as `{victim_user}` in 28% of val malicious rows; field names overwritten by fuzzing (e.g. `cloud-update.com=DocViewer`); invalid 3-octet IPs. |

### 3.3 Shortcut features (train / val LOG_CLS) [measured]
| Feature | Malicious | Benign | Rule F1 (train / val) |
|---|---|---|---|
| `anomaly_score` | 0.60–0.90 | 0.001–0.40 | perfect separation; **must never be an input** |
| Timestamp year 2026 | 66.7% / 56.4% | 0% / 0% | 0.80 / 0.72 |
| Label string `MITRE T####` in text | 53.6% / 87.3% | 0% / 0% | 0.70 / 0.93 |
| 2026 timestamp OR MITRE string | — | — | **0.973 / 1.000** |
| Row is a single line | ~95% / ~100% | ~0% | **0.973 / 1.000** |
| 3-octet (invalid) IP present | ~0% / 20% | 69% / 94% | — |
| Narrative words (`malicious`, `unauthorized`, `compromis…`) | 11% / 87% | 0% / 0% | — |
| `NORMAL corporate egress` marker (val) | 0% | 99.3% | — |
| `metadata` non-empty | 46% | 0.8% | — |

### 3.4 Verdict
| Question | Answer |
|---|---|
| Do the labels support binary log triage? | Yes in principle, but the labels are noisy and leak through surface artifacts. |
| Do they support evidence grounding? | No explicit evidence labels. **We can derive them by construction** (see §4). |
| Do they support insufficient evidence? | No. Must be constructed. |
| Cross-source generalisation? | Yes. The log-type field plus disjoint val sources give natural OOD splits. |
| Licence for redistribution of a derivative? | Apache-2.0, so a derived dataset is OK with attribution and a NOTICE. The phishing test split is excluded (upstream licence unverified). |
| Provenance for claims about "real-world" performance? | **No.** All results on it are synthetic-data results and must be labelled as such. |

---

## 4. Dataset recommendation

### 4.1 Alternatives considered
| Dataset | Licence [source] | Real / lab / synthetic | Format & labels | Verdict |
|---|---|---|---|---|
| **Splunk attack_data** | Apache-2.0 | Lab-generated (Attack Range) | Raw logs; technique-level YAML metadata, **no per-event labels** | Best external check. Needs ~150 hand-labelled windows (stretch). |
| OTRF Security-Datasets (Mordor) | **Conflicting**: LICENSE file MIT, README says GPL-3.0 | Lab-generated | Raw Windows telemetry; per-file labels unclear | Avoid until the licence is clarified. |
| EVTX-ATTACK-SAMPLES | GPL-3.0 | Not stated (attack samples) | Binary EVTX, technique-level folders | Copyleft and parsing cost. Skip. |
| Loghub | Research/academic use, citation required, no SPDX | Mix of production and lab | System logs (HDFS, BGL…), anomaly labels | Not security-attack data. Skip. |
| CIC-IDS2017 | Research use with citation, no SPDX | Testbed | Numeric flow features + PCAP | Not text logs. Skip. |
| AIT Log Data Set v2 | Not verified this session | Testbed | Multi-host logs | Possible future work. |

### 4.2 Recommendation [proposal]
- **Primary training pool:** Astraea **train** LOG_CLS, canonicalised and windowed (below). Label it as **synthetic** everywhere.
- **In-distribution test:** held-out **template clusters** from the same sources.
- **Cross-source OOD test:** whole held-out source families (e.g. hold out `iam` + `kubernetes`), plus **canonicalised Astraea val** (netflow/CI-CD, never seen in training).
- **External sanity check (stretch):** ~150 hand-labelled windows from Splunk attack_data, labelled as **lab-generated**.
- **Out of scope:** phishing, IOC NER, attack-chain. MITRE mapping is optional because of label quality.

### 4.3 Canonicalisation & window construction (applied identically to all arms)
1. Drop `[TASK=…]` prefix, `anomaly_score`, `metadata`, `mitre_*`, `attack_stage` from the input.
2. Strip narrative suffixes after ` | ` (MITRE strings, `NORMAL corporate egress`, prose explanations).
3. Re-date **all** lines to a random date in a common range (removes the 2026 cue). Repair or randomise 3-octet IPs in both classes. Drop rows with unfilled `{placeholders}`.
4. Split benign bundles into individual lines (benign pool). Each malicious row becomes one candidate evidence line.
5. Build **windows** of k = 4–8 lines:
   - `benign`: benign lines only.
   - `malicious`: benign lines plus one malicious line at a random position. **The evidence line ID is known by construction.**
   - `insufficient_evidence`: benign lines plus a malicious line whose decisive fields are **redacted** (e.g. `CommandLine=<not collected>`). To stop `<not collected>` from becoming a new shortcut, redaction tokens are also inserted on *non-decisive* fields in benign and malicious windows.
6. **Gate:** every test set must make all §3.3 rule baselines score near chance. These checks run as unit tests.

Honest caveat: `insufficient_evidence` constructed by redaction is a **proxy** for real analyst ambiguity, not a measurement of it.

---

## 5. Final proposed USP

> **SentinelAI is a compact (0.8B) log-triage model and evaluation protocol. It returns a verdict (malicious / benign / insufficient evidence) with line-cited, verbatim evidence. It is evaluated on a shortcut-audited, cross-source benchmark where evidence correctness is measured against construction ground truth. We test, under size-matched controls, whether Adaption data refinement improves grounding and calibrated abstention beyond standard fine-tuning.**

Secondary contribution: a public, reproducible **shortcut audit** of the Astraea dataset, written constructively, with the canonicalisation code. This stands regardless of how the Adaption comparison turns out. A negative or null Adaption result would still be a valid finding and will be reported as such.

---

## 6. Model and training strategy

### 6.1 Base model
Adaption registry, text models under 10B [source: docs.adaptionlabs.ai/autoscientist/supported-models]: `Qwen/Qwen3.5-0.8B` (LoRA), `meta-llama/Llama-3.2-3B-Instruct` (LoRA/full), `google/gemma-3-4b-it` (LoRA/full), `mistralai/Mistral-7B-Instruct-v0.2` (LoRA).

| Model | Licence [source] | Pros | Cons |
|---|---|---|---|
| **Qwen3.5-0.8B (primary)** | Apache-2.0 | Cheapest/fastest for 3–4 arms × several eval sets; clean redistribution | Lower capacity, so JSON validity and grounding are a risk; must disable any "thinking" mode |
| Llama-3.2-3B-Instruct (replication) | Llama 3.2 Community Licence, gated | Strong instruction-following | Licence obligations ("Built with Llama", naming); 4× cost |
| Gemma-3-4B-it | Gemma Terms, gated | Strong | Terms review needed |

### 6.2 Experimental arms (same base, same tokenizer/prompt template, same eval)
| Arm | Training data | Purpose |
|---|---|---|
| **A. Base** | none (zero-shot, same prompt + schema) | Floor |
| **B. Standard SFT** | Canonicalised windows + **templated** target JSON (verdict, evidence lines/quotes, short templated rationale) | Control |
| **C. Adaption-refined SFT** | Same source windows → Adaptive Data (prompt rephrasing of the *instruction only*; completion generation for rationales; optional `expand`) → **verification gate** → SFT | Treatment |
| B0. Raw-Astraea SFT (optional) | Original Astraea text/labels, shortcuts intact | Shows shortcut collapse on our test sets |
| C+. AutoScientist (optional) | C data + AutoScientist's own recipe search | Shows the "full Adaption" result, reported separately because recipe ≠ fixed |

**Fairness controls**
- B and C use the **same trainer and hyperparameters** (LoRA r, alpha, LR, epochs, seed), selected once on the dev set with B and then frozen.
- **Size matching:** if Adaption `expand` adds rows, B gets the same number of rows (more windows from the pool) and the same token budget.
- 3 seeds per arm if budget allows; otherwise 1 seed with bootstrap CIs, stated as a limitation.
- Day-1 check: whether AutoScientist can train with a fixed recipe and no augmentation (`max_iterations=1`). If yes, all arms train on Adaption/Together. If not, B and C both train on the same external LoRA setup (Kaggle GPU), and Adaption is used for data only in C plus the separate C+ arm.

### 6.3 Adaption-specific risks and mitigations
- **Adaptive Data rewrites prompts and generates fresh completions** [source]. That could corrupt logs or change labels. Mitigations:
  - Map the log window to the **`context`** column so it is not rephrased. Verify on a 50–100-row pilot before the full run.
  - **Verification gate:** reject any refined row whose JSON is invalid, whose verdict ≠ ground truth, whose evidence line IDs ≠ ground truth, or whose quotes are not verbatim substrings of the input. Report the rejection rate as a result.
  - **Contamination check:** n-gram / normalised-template overlap between generated rows and every test set. Report it, and drop offenders.
- Adaptive Data evaluation gives only aggregate `score_before/after` [source]. It is reported, but it is **not** our success metric.

### 6.4 Safety
Defensive scope only. Outputs are verdicts and evidence, never attack instructions. Before release, spot-check the fine-tuned model against a small set of harmful-request prompts and compare with the base model; CyberLLMInstruct reports safety degradation after security fine-tuning.

---

## 7. Evaluation methodology

### 7.1 Splits and leakage prevention
1. **Template-cluster split:** normalise lines (digits→0, hex→H, IP/domain/user→placeholders) and group by signature. Clusters go entirely to train, dev or test, with no near-duplicate crossing.
2. **Source-family holdout** for OOD (e.g. iam + kubernetes held out), plus canonicalised Astraea val as a second OOD set.
3. Windows are built **after** line-level splitting. Benign bundle lines stay with their bundle's split.
4. Adaption only ever receives the **train** split. Generated rows are checked for overlap with test.
5. Dev is used for all choices. **Test is frozen, hashed (SHA-256 manifest), and evaluated once per arm** at the end.
6. Rule-baseline gate (§4.3 step 6) on every test set.

### 7.2 Metrics
| Capability | Metric |
|---|---|
| Classification | Macro-F1 (3 classes), per-class P/R, benign false-positive rate, balanced accuracy |
| Evidence grounding | Evidence-line precision/recall/F1 vs construction ground truth; **quote validity** (% of quoted strings that occur verbatim in the input, i.e. hallucination rate) |
| Insufficient evidence | `insufficient_evidence` recall/precision; **over-claim rate** (malicious on insufficient windows); **over-abstain rate** (abstaining on clear windows) |
| Cross-source generalisation | All of the above on ID vs OOD; report the ID→OOD drop |
| Shortcut robustness | **Counterfactual flip rate** under label-preserving edits: re-date to 2026, add an irrelevant `T1059` token to a benign line, reorder lines, re-randomise IPs/hosts |
| Format | % valid schema JSON (invalid output counts as wrong, not skipped) |

**Statistics:** 95% bootstrap CIs (1,000 resamples) and paired McNemar tests for B vs C. Primary hypothesis fixed in advance: *C > B on evidence-F1 and on insufficient-evidence F1 on the OOD set.* Everything else is secondary or exploratory. Rationale fluency is not scored automatically; there is at most a 50-item human spot check, reported as qualitative.

---

## 8. Model input / output schema

**Input (prompt)**
```
System: You are a defensive security log triage assistant. Use only the numbered log lines provided.
User:
Classify the window. Cite evidence by line number and exact quote.
If the lines do not contain enough evidence to decide, answer insufficient_evidence.
<logs>
L1: 2025-06-02T10:14:22Z host=app-07 sshd[4012]: Accepted publickey for deploy from 10.20.4.17 port 50122
L2: ...
L6: ...
</logs>
Respond with JSON only.
```

**Output (JSON, verdict first for parsing robustness)**
```json
{
  "verdict": "malicious | benign | insufficient_evidence",
  "evidence": [
    {"line": 3, "quote": "CommandLine='C:\\Users\\Public\\svchost.exe --connect 138.127.91.131:8443'"}
  ],
  "rationale": "At most 2 sentences that refer only to cited lines.",
  "missing_evidence": "Only for insufficient_evidence: what data would resolve it, else null."
}
```
Rules: `evidence` is empty for `benign`; non-empty for `malicious`; for `insufficient_evidence` it cites the suspicious-but-incomplete line. No MITRE field in v1, because Astraea's technique labels are too noisy.

---

## 9. Repository structure (new repo `sentinelai`, separate from CareRing-BioQR)

```
sentinelai/
├── README.md                  # question, results table, synthetic-data disclosure
├── LICENSE                    # Apache-2.0  (+ NOTICE crediting Astraea)
├── .gitignore                 # .env, data/raw, data/interim, *.parquet, checkpoints
├── .env.example               # ADAPTION_API_KEY=, HF_TOKEN=  (names only, no values)
├── requirements.txt           # pinned
├── configs/                   # data.yaml, train.yaml, eval.yaml (seeds, k, holdouts)
├── docs/
│   ├── research_report.md
│   ├── astraea_audit.md
│   ├── data_card.md  model_card.md  decisions.md
├── src/sentinel/
│   ├── data/      download.py audit.py canonicalize.py split.py windows.py redact.py targets.py
│   ├── refine/    adaption_client.py (key from env only) verify.py contamination.py
│   ├── train/     lora_train.py (or Kaggle notebook) 
│   └── eval/      infer.py parse.py metrics.py counterfactual.py stats.py rule_baselines.py
├── scripts/       01_audit.py 02_build_data.py 03_refine.py 04_train.py 05_eval.py
├── tests/         test_canonicalize.py test_no_shortcuts.py test_no_leakage.py test_schema.py
├── data/manifests/            # SHA-256 of every split (committed); data itself is gitignored / on HF
└── results/                   # metrics JSON + figures (committed)
```
Secrets are read only from environment variables. A pre-commit secret scan (e.g. `gitleaks`) runs before the first push.

---

## 10. Day-by-day plan (≈3–4 h/day; deadline **17 Dec**, confirm exact time/timezone)

| Day | Goals | Exit criterion |
|---|---|---|
| **Sat 13 Dec** (after approval, ~1 h) | Confirm rules, deadline and required deliverables on HackCulture. Create repo, secrets hygiene, commit the audit scripts and `astraea_audit.md` | Audit reproducible from one command |
| **Sun 14 Dec** | Canonicaliser, template-cluster + source split, window builder, redaction, templated targets, leakage and shortcut tests. **Freeze test sets.** Adaption pilot on 50–100 rows: are logs untouched in `context`, and do labels drift? Check AutoScientist fixed-recipe option and inference access | Rule baselines ≈ chance on test; pilot verified |
| **Mon 15 Dec** | Full Adaptive Data run on train subset (≥1,000 rows), verification gate, contamination check, size-matched B set. Zero-shot arm A eval. Launch B and C training | A results in; B and C trained |
| **Tue 16 Dec** | Evaluate B and C (ID, OOD, counterfactual, insufficient), bootstrap and McNemar, error analysis. Optional: B0, C+ | Results table with CIs |
| **Wed 17 Dec** | Publish model (HF + Kaggle) with model card, derived dataset with data card (synthetic disclosure, attribution), GitHub repo, short write-up. Submit with ≥3 h buffer | Submitted |

**Cut list, dropped in this order if behind:** Llama-3B replication → Splunk external set → C+ AutoScientist arm → B0 raw-SFT arm → multiple seeds. The core is A, B and C on ID + OOD.

## 11. Open risks / decisions needed
1. **Deadline:** the HackCulture listing shows Nov 19 – Dec 21; you said Dec 17. Please confirm.
2. **Where training runs:** Adaption-only vs Adaption data + external LoRA. This depends on the Day-1 check.
3. **0.8B capacity:** if A and B produce <90% valid JSON on dev, switch the primary model to Llama-3.2-3B (needs gated access accepted on HF).
4. **Credits:** how many Adaption credits do you have? This sets the refinement row count.
5. **Repo:** create a new private GitHub repo `sentinelai`? The current session repo (CareRing-BioQR) is unrelated.

## Sources
- Astraea: https://huggingface.co/datasets/auren-research/astraea-unified-threat (all statistics in §3 computed locally from train/val/test parquet)
- Adaption docs: https://docs.adaptionlabs.ai/autoscientist/supported-models/ , https://docs.adaptionlabs.ai/adaptive-data/overview/ , https://adaptionlabs.ai/info/what-is-adaption
- Challenge: https://hackculture.io/hackathons/adaptive-intelligence-challenge
- OpenSOC-AI https://arxiv.org/pdf/2604.26217 · https://arxiv.org/pdf/2606.18190 · https://arxiv.org/html/2601.07790 · https://www.mdpi.com/2624-800X/5/3/55 · AuditBench https://arxiv.org/pdf/2606.10281 · https://arxiv.org/pdf/2608.12444 · https://arxiv.org/pdf/2610.41191 · CyberLLMInstruct https://arxiv.org/abs/2503.09334 · Shortcut learning https://arxiv.org/pdf/2208.11857 , https://aclanthology.org/2024.emnlp-main.679.pdf , https://arxiv.org/pdf/2310.16228 · Abstention survey https://arxiv.org/html/2407.18418v3
- Datasets: https://github.com/splunk/attack_data · https://github.com/OTRF/Security-Datasets · https://github.com/sbousseaden/EVTX-ATTACK-SAMPLES · https://github.com/logpai/loghub · https://www.unb.ca/cic/datasets/ids-2017.html
- Models: https://huggingface.co/Qwen/Qwen3.5-0.8B · https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct · https://huggingface.co/google/gemma-3-4b-it
