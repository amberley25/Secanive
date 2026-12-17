<div align="center">

# 🛡️ SECANIVE

**Evidence-aware security log triage with a compact language model**

*Can a 2B-parameter model label a window of security logs as malicious, benign or insufficient evidence, cite the exact line behind its verdict, and admit when the logs cannot decide?*

[![Live demo](https://img.shields.io/badge/Live_demo-onrender.com-2f6fd6?style=for-the-badge)](https://sentinelai-y57d.onrender.com)
[![Hugging Face](https://img.shields.io/badge/🤗_Model-Hugging_Face-ffcc4d?style=for-the-badge)](https://huggingface.co/Amby123/sentinelai-qwen3.5-2b-lora)
[![Kaggle](https://img.shields.io/badge/Model-Kaggle-20beff?style=for-the-badge&logo=kaggle&logoColor=white)](https://www.kaggle.com/models/amberleya/sentinelai-qwen3-5-2b-lora)

![Python](https://img.shields.io/badge/Python-3.12%2B-3776ab?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61dafb)
![Qwen3.5-2B + LoRA](https://img.shields.io/badge/Qwen3.5--2B-LoRA-7a4cc2)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

Entry for the **Adaption Adaptive Intelligence Challenge 2026**. Formerly named SentinelAI, so the repository and model links keep that name. Research prototype on synthetic data, not a production security product.

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview_dark.png">
  <img alt="SECANIVE overview: base vs fine-tuned results, known vs unseen log sources, attacks detected by family" src="docs/images/overview.png">
</picture>

---

## 🔑 Key research finding

> Fine-tuning can substantially improve structured output compliance and performance on familiar attack families **without producing reliable generalisation to unfamiliar threats**.
>
> **A model that produces valid, evidence-formatted security assessments is not necessarily a model that can reliably identify malicious activity.** The fine-tuned model answers in perfect JSON with verbatim evidence, yet flagged **0 of 76** and **1 of 320** malicious windows from attack families it had never seen, calling them benign.
>
> This negative result is a central finding of the project, not a limitation hidden behind aggregate metrics.

## 📊 Results

Same prompt, decoding and scorer for both models. Invalid outputs count as wrong and are never dropped. 95% bootstrap CIs and per-class tables are in [`results/RESULTS.md`](results/RESULTS.md), with an independent re-computation in [`results/VERIFICATION.md`](results/VERIFICATION.md).

| Test set | Metric | A · Base Qwen3.5-2B | B · + LoRA fine-tune |
| --- | --- | ---: | ---: |
| **Known log sources** (642 windows, unseen templates) | Macro-F1 | 14.9 | **89.1** |
| | Valid JSON | 33.3% | **100%** |
| | Evidence accuracy | 5.2% | **78.2%** |
| | Insufficient-evidence recall | 2.5% | **97.5%** |
| **Unseen log sources** (800 windows, EDR + Kubernetes) | Macro-F1 | 11.1 | **38.6** |
| | Valid JSON | 17.1% | **100%** |
| | Evidence accuracy | 1.5% | 12.7% |

**Where it breaks:** the fine-tuned model caught every malicious window from attack families it trained on (164/164), but almost none from new ones.

<img alt="Detection by attack family table" src="docs/images/detection_by_family.png">

## 🧠 What the model does

Each input is a window of 4–8 numbered log lines. The model must return one JSON object:

```json
{
  "verdict": "malicious | benign | insufficient_evidence",
  "evidence": [{ "line": 2, "quote": "exact text copied from line 2" }],
  "rationale": "one or two sentences",
  "missing_evidence": "what would be needed to decide, or null"
}
```

`insufficient_evidence` is a first-class answer: when a suspicious line's decisive fields (command line, target, destination) were not collected, the honest response is "cannot tell", not a guess.

<div align="center">
<img alt="Recorded answers of the base and fine-tuned models on one window" src="docs/images/evidence_base_vs_finetuned.png" width="620">
</div>

## 🌐 The web app

**Live:** [sentinelai-y57d.onrender.com](https://sentinelai-y57d.onrender.com). It runs on a free plan, so the first visit after idle can take about a minute.

| Page | What you can do |
| --- | --- |
| **Overview** | Real results charts, the key finding, dataset label mix and ATT&CK tactics |
| **Event Analysis** | Paste or upload logs and get a verdict with cited lines (labelled **DEMO**: transparent rules, unless a model is loaded) |
| **Evidence Explorer** | Open any test window and compare the recorded answers of models A and B, each quote checked against the log |
| **Evaluation** | Every metric with 95% CIs, confusion matrices, the per-family detection table |
| **Threat Intelligence · Datasets · Models · Experiments · Analytics · About** | Data audit, checksums, model registry, experiment history (including the rejected ones) |

Every panel carries a **REAL DATA**, **DEMO** or **PENDING** badge, there is a light/dark switch, and a built-in **User manual** (bottom right) explains every score. On the public site, nothing a visitor pastes is stored.

## 🔬 Experiment design

| Arm | Model | Training |
| --- | --- | --- |
| **A** | Qwen3.5-2B base (HF rev `15852e8c`) | none |
| **B** | Same base + LoRA (r 16, α 32) | 2,000 audited training windows, 2 epochs, Kaggle T4 |

- **Data:** synthetic, built from the [Astraea Unified Threat Dataset](https://huggingface.co/datasets/auren-research/astraea-unified-threat) (Apache-2.0). Our audit found its published splits are solvable by a one-line rule, so we rebuilt it into windows with counterfactual benign twins and evidence redaction. A shortcut gate caps simple rules at 0.37 macro-F1. See [`docs/data_audit.md`](docs/data_audit.md) and [`docs/leakage_audit.md`](docs/leakage_audit.md).
- **Frozen splits:** train 2,000 · dev 234 · test (known sources) 642 · test (unseen sources) 800, with SHA-256 manifests.
- **Metrics:** macro-F1, per-class P/R/F1, confusion matrix, insufficient-evidence P/R, confident-wrong-call rate, evidence accuracy, verbatim quote rate, valid JSON rate, bootstrap CIs and a paired bootstrap for B − A. See [`docs/methodology.md`](docs/methodology.md).

## 🧪 Use of Adaption

- **Adaptive Data:** one refinement run of the training split (20 credits). Only **1 of 2,000** refined rows passed our validation gate (it rewrote 38% of verdicts), so the output was **rejected** and nothing trained on it. Full analysis: [`docs/adaptive_data_experiment.md`](docs/adaptive_data_experiment.md).
- **Visualize:** a train-only profile of the dataset (class balance, evidence position, log sources, redactions) was uploaded for analysis in the Adaption app. See [`docs/visualize/`](docs/visualize/).
- **AutoScientist:** not run. Its model list moved the project to Qwen3.5-2B, but no paid run was approved. See [`docs/autoscientist_status.md`](docs/autoscientist_status.md).

## 🚀 Run it yourself

```bash
git clone https://github.com/amberley25/SentinelAI && cd SentinelAI
pip install -r requirements-web.txt
PYTHONPATH=src uvicorn sentinel.api.main:app --port 8000   # open http://localhost:8000
```

On Windows: `.\scripts\serve.ps1`. To reproduce the metrics from the committed raw model outputs (no GPU needed):

```bash
pip install -r requirements.txt
PYTHONPATH=src pytest -q
PYTHONPATH=src python scripts/07_report.py --pred results/kaggle --data data/frozen --out results
```

Deploy your own copy on Render with the included [`render.yaml`](render.yaml) (steps in [`docs/website.md`](docs/website.md)). Full reproduction, including the Kaggle GPU runs: [`docs/reproducibility.md`](docs/reproducibility.md).

## 📁 Repository layout

```
src/sentinel/data     canonicalisation, leakage-safe splits, windows, targets
src/sentinel/eval     parser, metrics, bootstrap statistics, shortcut baselines
src/sentinel/refine   verification gate used on Adaptive Data output
src/sentinel/api      FastAPI backend (serves the app and re-scores raw model outputs)
web/                  React 19 + TypeScript + Tailwind + Recharts front end (prebuilt in web/dist)
scripts/              00 download · 02 build frozen splits · 03 training file · 05 evaluate · 06 LoRA train · 07 report
kaggle/               notebook code and metadata for the GPU runs
data/frozen/          frozen synthetic splits + manifest
results/              raw generations, per-split metrics, RESULTS.md, summary.json
docs/                 methodology, audits, architecture, limitations, model card, decisions, experiment log
```

## ⚠️ Limitations

Synthetic, template-built data. A narrow unseen-source split (EDR and Kubernetes). One training seed. The model does not transfer to unseen attack families. **Do not use it to triage real alerts.** See [`docs/limitations.md`](docs/limitations.md) and the [model card](docs/model_card.md).

## 🔒 Secrets

Credentials come only from environment variables (`.env.example`); `.env` is never committed. The hosted site needs no secrets.

## 📄 License

Code: [MIT](LICENSE). Data derived from Astraea (Apache-2.0); see [`NOTICE`](NOTICE).
