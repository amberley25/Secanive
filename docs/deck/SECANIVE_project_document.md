# SECANIVE
## Evidence-Driven Cybersecurity Intelligence System

**Project:** SECANIVE  
**Previous name:** SentinelAI  
**Category:** Artificial Intelligence · Cybersecurity · Large Language Models  
**Challenge:** Adaption Adaptive Intelligence Challenge  
**Base model:** Qwen3.5-2B  
**Dataset:** Astraea Unified Threat (adapted into an audited synthetic research dataset)  
**Deployment:** Render  
**Code repository:** https://github.com/amberley25/SentinelAI  
**Hugging Face:** https://huggingface.co/Amby123/sentinelai-qwen3.5-2b-lora  
**Kaggle:** https://www.kaggle.com/models/amberleya/sentinelai-qwen3-5-2b-lora  
**Application URL:** https://sentinelai-y57d.onrender.com

---

# 1. Executive Summary

SECANIVE is an evidence-driven cybersecurity intelligence system designed to analyse security log data and identify potentially malicious activity.

Modern computer systems generate large quantities of logs containing records of user activity, authentication attempts, system events, network activity and application behaviour. These logs can contain indicators of cyberattacks, but manually reviewing large volumes of data is challenging.

SECANIVE explores how a compact language model can assist with this task.

The system uses a fine-tuned Qwen3.5-2B model to analyse short windows of security logs and produce one of three verdicts:

1. **Malicious:** The available evidence indicates potentially malicious activity.
2. **Benign:** The available evidence indicates normal activity.
3. **Insufficient evidence:** The available information is not enough to make a reliable determination.

In addition to its verdict, the model is designed to return an evidence line, a rationale and any missing evidence.

The central principle is that cybersecurity AI should not merely produce a classification. Its output should be inspectable by a human analyst.

The project includes:
- An audited dataset and evaluation methodology.
- A base-model versus fine-tuned-model experiment.
- A LoRA fine-tuned Qwen3.5-2B adapter.
- Evaluation on familiar and unseen log sources.
- A web application for inspecting logs and comparing model predictions.
- Documentation of failed experiments and model limitations.

The research revealed an important limitation: a model can achieve strong performance on familiar attack patterns while failing to recognise attacks from an unfamiliar family.

SECANIVE is a research prototype evaluated on synthetic data. It is not a production-ready security product.

---

# 2. Origin and Motivation

## 2.1 The problem

Computer systems continuously generate logs.

A log can record:
- User login attempts.
- Authentication failures.
- File access.
- Network connections.
- Process execution.
- Permission changes.
- Cloud activity.
- Application errors.
- System configuration changes.

These records are useful for cybersecurity investigations.

For example, a series of unusual authentication events or suspicious permission changes may indicate a security incident.

However, security teams face several challenges:

- Large volumes of log data.
- Different log formats across systems.
- Difficulty identifying relevant events.
- Time-consuming investigation.
- False positives from automated detection systems.
- Alerts that do not provide enough supporting evidence.

## 2.2 The research question

The project began with the following question:

**Can a compact AI model analyse security logs, identify suspicious activity, provide supporting evidence and communicate when the available evidence is insufficient?**

The goal was not simply to build another malicious-versus-benign classifier.

The goal was to investigate evidence-grounded cybersecurity analysis.

## 2.3 The core idea

SECANIVE processes a short window of security log lines and generates a structured response.

Instead of returning only a label, it attempts to explain:
- What it detected.
- Which line supports the verdict.
- Why that line matters.
- What additional evidence is missing.

This makes the output easier for a human analyst to inspect.

---

# 3. Objectives

The primary objectives were:

1. Develop a compact AI-based security log analysis system.
2. Fine-tune an existing language model for cybersecurity log triage.
3. Support malicious, benign and insufficient-evidence classifications.
4. Encourage evidence-grounded predictions.
5. Reduce dependence on superficial dataset patterns.
6. Evaluate performance on familiar and unfamiliar data.
7. Compare a pretrained base model with its fine-tuned version.
8. Build a web interface to inspect model outputs.
9. Investigate Adaption's Adaptive Data capabilities.
10. Document experimental failures and generalisation limitations.

---

# 4. System Architecture

SECANIVE consists of four main parts:

1. Input and log processing.
2. AI inference.
3. Evidence and verdict generation.
4. Web-based inspection and evaluation.

## 4.1 Overall workflow

A user supplies a security log window.

The application sends the log window and the fixed model prompt to the selected model.

The model generates a structured response.

The application displays the verdict, supporting evidence, rationale and missing evidence.

The analyst can inspect the original log lines and compare the base model with the fine-tuned model.

## 4.2 Workflow diagram

User-provided security logs  
↓  
Log window processing  
↓  
Fixed instruction prompt  
↓  
Qwen3.5-2B base model or fine-tuned adapter  
↓  
Structured model response  
↓  
Verdict + evidence + rationale + missing evidence  
↓  
Web application  
↓  
Human inspection and comparison

## 4.3 Input

The model receives:
- A fixed task prompt.
- A short window containing security log lines.

The training and evaluation pipeline was audited to ensure that gold labels and evaluation metadata were not supplied to the model as input.

## 4.4 Output format

The project uses a structured JSON response with four main fields:

**verdict**
- malicious
- benign
- insufficient_evidence

**evidence**
- The cited log line or lines supporting the verdict.

**rationale**
- An explanation of the model's decision.

**missing_evidence**
- Information that would be useful but is unavailable in the supplied logs.

The output contract helps make model responses consistent and machine-readable.

Important distinction: valid JSON does not guarantee a correct verdict or a correct evidence citation.

---

# 5. Technology Stack

| Technology | Purpose |
|---|---|
| Qwen3.5-2B | Pretrained language model |
| LoRA | Parameter-efficient fine-tuning |
| Python | Data preparation, training and evaluation |
| Hugging Face | Model hosting and distribution |
| Kaggle | GPU-based model experimentation |
| Adaption | Adaptive Data experiment and data analysis |
| React / Vite | Web application frontend |
| Python backend | Application API and model-related workflows |
| Render | Web application deployment |
| GitHub | Source code, version control and documentation |

The exact dependency versions and complete deployment configuration should be taken from the repository's final configuration files.

---

# 6. Dataset and Data Preparation

## 6.1 Dataset source

The project used the Astraea Unified Threat dataset.

Original dataset repository:

https://huggingface.co/datasets/auren-research/astraea-unified-threat

The dataset was used as the starting point for creating a controlled research dataset.

## 6.2 Dataset auditing

Before training, the original dataset splits were audited.

The audit identified a serious concern: a simple one-line rule could exploit shortcuts in the original splits.

This meant a model might achieve high scores by learning superficial formatting or dataset patterns rather than recognising meaningful security behaviour.

Two important issues were investigated.

### Issue 1: Formatting shortcuts

Some malicious examples used a log format that benign examples did not use.

This created an opportunity for a model to learn formatting differences instead of actual attack indicators.

Harmless benign twins were introduced to reduce this shortcut.

### Issue 2: Label-dependent examples

Some malicious examples depended on label information rather than evidence visible in the log itself.

The dataset was restricted to 17 attack types where the log contained evidence supporting the attack classification.

## 6.3 Frozen dataset splits

The resulting frozen dataset contained 3,676 windows.

| Split | Records |
|---|---:|
| Training | 2,000 |
| Development | 234 |
| In-domain test | 642 |
| Out-of-domain test | 800 |
| **Total** | **3,676** |

The out-of-domain evaluation introduced unseen log sources, including EDR and Kubernetes.

The splits were frozen to protect evaluation integrity.

The data audit also checked for overlap between training and testing records.

No log line was found in both training and test sets.

## 6.4 Training data composition

The training dataset contained:

| Verdict | Records | Percentage |
|---|---:|---:|
| Benign | 800 | 40% |
| Malicious | 800 | 40% |
| Insufficient evidence | 400 | 20% |
| **Total** | **2,000** | **100%** |

The training dataset covered 12 attack families.

Family representation was uneven.

For example:
- IAM graph read/write grant: 443 records.
- Linux SSH password on unusual port: 64 records.

This difference is relevant when interpreting model generalisation.

## 6.5 Dataset quality checks

The dataset profile reported:
- 2,000 unique window IDs.
- No exact duplicate rows.
- No missing core fields.
- 1,200 non-benign windows with evidence metadata.
- 800 benign windows without evidence metadata.
- Evidence lines positioned within the corresponding log windows.
- Evidence-position labels matching the recorded evidence line and window length.

The evidence-position analysis found that 65.9% of the 1,200 non-benign windows placed the evidence in the middle.

These findings were also explored through Adaption's data-analysis capabilities.

---

# 7. Leakage and Shortcut Audit

A separate audit examined whether the model could access information that should only be used for evaluation.

The audit examined the input construction, training pipeline and evaluation pipeline.

## 7.1 Findings

The audit reported that:
- The model receives the fixed prompt and log lines.
- Gold verdict labels are not included in model inputs.
- Attack-family metadata is not included in model inputs.
- Evidence-position metadata is not included in model inputs.
- Evidence-source metadata is not included in model inputs.
- Evaluation labels are used after generation for scoring.
- Test windows are not used in training.

The audit also identified potential shortcut signals.

### Redaction-count signal

The number of redacted fields was present in the log text.

Insufficient-evidence examples had a higher average redaction count.

A simple redaction-count rule achieved approximately 0.28 precision for insufficient-evidence classification.

The model achieved a higher score, but the presence of this signal remains an important limitation to document.

### Unseen EDR signal

Some malicious unseen-source windows contained the distinctive string `rule=Suspicious_Process_Creation`.

The model missed all 30 of those windows.

This did not inflate the reported detection results.

## 7.2 Overall interpretation

The audit did not identify direct gold-label leakage into model inputs.

However, the existence of correlations and shortcuts in synthetic data remains a concern.

A clean input pipeline does not automatically establish that a model has learned robust security reasoning.

---

# 8. Model Development

## 8.1 Base model

The selected pretrained model was Qwen3.5-2B.

The base model served as the baseline for comparison.

It was evaluated using the same task definition and structured-output requirements as the fine-tuned model.

## 8.2 Fine-tuning

The project used LoRA, or Low-Rank Adaptation.

LoRA is a parameter-efficient fine-tuning method that introduces trainable low-rank matrices into selected model layers rather than updating every original model parameter.

This reduces the number of parameters that need to be trained.

The fine-tuning experiment used:
- Base model: Qwen3.5-2B.
- LoRA rank: 16.
- LoRA alpha: 32.
- LoRA dropout: 0.05.
- Training records: 2,000.
- Epochs: 2.
- Training steps: 250.
- Learning rate: 0.0002.
- Effective batch size: 16.
- Maximum sequence length: 1,280 tokens.
- Optimiser/training schedule: cosine learning-rate schedule with 3% warmup.
- Precision: FP16.
- Random seed: 20261216.
- Hardware: one Kaggle Tesla T4.
- Approximate training duration: 82 minutes.

The training used answer-only loss, meaning the model was trained to predict the response portion rather than reproduce the input prompt.

## 8.3 Model adapter

The trained adapter was uploaded to Hugging Face.

Repository:

https://huggingface.co/Amby123/sentinelai-qwen3.5-2b-lora

The published bundle included:
- `adapter_model.safetensors`
- `README.md`
- `training_config.json`
- `eval_results.json`
- `adapter_config.json`
- `prompt_v2.txt`
- `SHA256SUMS.txt`

The adapter file was approximately 43.7 MB.

The uploaded checkpoint was checksum-verified against the training artifact.

---

# 9. Experimental Evaluation

The experiment compared two model configurations.

**Model A:** Base Qwen3.5-2B.

**Model B:** Fine-tuned Qwen3.5-2B with LoRA.

Both models used the same prompt, decoding conditions and evaluation methodology.

## 9.1 Familiar log sources

| Metric | Base model | Fine-tuned model |
|---|---:|---:|
| Macro-F1 | 14.9% | 89.1% |
| Valid JSON | 33.3% | 100% |
| Evidence accuracy | 5.2% | 78.2% |
| Insufficient-evidence recall | 2.5% | 97.5% |

The fine-tuned model demonstrated a substantial improvement on familiar log sources.

## 9.2 Unseen log sources

| Metric | Base model | Fine-tuned model |
|---|---:|---:|
| Macro-F1 | 11.1% | 38.6% |
| Valid JSON | 17.1% | 100% |
| Evidence accuracy | 1.5% | 12.7% |
| Malicious recall | 3.1% | 0.3% |

The results showed that the fine-tuned model struggled to identify malicious activity in the out-of-domain evaluation.

Its improved structured-output performance did not translate into reliable attack detection on unfamiliar log sources.

## 9.3 Unseen attack-family evaluation

The model was also evaluated on an attack family absent from training.

Reported results:

| Evaluation | Fine-tuned model |
|---|---:|
| Familiar attack families | 164/164 detected |
| Unseen attack family | 0/76 detected |

The unseen attack-family result is particularly important.

The model performed well on attack families represented during training but failed to detect the evaluated attack family that was absent from training.

The separate out-of-domain test also reported only 1 detection among 320 malicious windows.

These are different evaluation groups and should not be combined.

## 9.4 Interpretation

The results reveal three separate dimensions of performance:

1. Classification performance.
2. Structured-output reliability.
3. Generalisation to unfamiliar threats.

A model can produce valid JSON without making correct cybersecurity decisions.

Likewise, high performance on familiar patterns does not guarantee that a model can identify new attack families.

This is the central research finding of SECANIVE.

---

# 10. Adaptive Data Experiment

Adaption's Adaptive Data capability was tested using the training dataset.

The objective was to investigate whether adaptive refinement could improve training-data quality.

The dataset used for the experiment was:

`sentinel_train_v1`

The experiment used 2,000 training records.

## 10.1 Experiment result

Only 1 of the 2,000 refined rows passed the project's validation checks.

The refinement changed verdicts on approximately 38% of records.

It also relabelled 604 of the 800 benign examples.

Other problems included:
- Changed verdicts.
- Incorrect interpretation of difficult benign examples.
- Blank or altered log lines.
- Output-format problems.

## 10.2 Decision

The refined dataset was rejected.

It was not used for model training.

The original frozen training dataset remained unchanged.

This was an important data-integrity decision: an automated refinement system should not be trusted simply because it produces a modified dataset.

The failed experiment was retained as a documented result rather than hidden.

---

# 11. Adaption Visualisation and Data Analysis

The project also used Adaption's data-analysis capabilities to inspect the training dataset.

The dataset profile was named:

`sentinel_train_profile`

It contained the 2,000 training records and excluded test data.

## 11.1 Evidence position analysis

The analysis examined where evidence appeared within log windows.

Findings:
- 65.9% of non-benign windows had evidence in the middle.
- Windows events were the largest source category, with 504 windows.
- Evidence-position labels matched the recorded evidence locations.

## 11.2 Class and attack-family balance

The analysis examined:
- Benign, malicious and insufficient-evidence proportions.
- Attack-family distribution.
- Class balance within attack families.

The three verdict categories were broadly consistent across the 12 attack families, but family sizes were uneven.

## 11.3 Data quality analysis

The analysis checked:
- Duplicate records.
- Missing fields.
- Window lengths.
- Evidence positions.
- Class composition.
- Correlations between log-window length and character count.

The number of log lines and the number of characters had a strong positive correlation of approximately 0.864.

## 11.4 AutoScientist

The historical experiment record identified AutoScientist as not run.

Therefore, the project must not claim that AutoScientist was used.

The project should distinguish between:
- Adaptive Data: tested, refined dataset rejected.
- Visualisation/data analysis: performed.
- AutoScientist: not run.

---

# 12. Web Application

A web application was developed to make the experiment inspectable.

The objective was to present model outputs and evaluation findings through a usable interface rather than relying exclusively on notebooks and command-line reports.

## 12.1 Main capabilities

The application supports:
- Log-window inspection.
- Model verdict display.
- Base-model versus fine-tuned-model comparison.
- Evidence-line inspection.
- Missing-evidence inspection.
- Evaluation-result exploration.
- Dataset information.
- Experiment information.

## 12.2 Model comparison

The comparison interface displays the predictions of the base model and fine-tuned model side by side.

This allows users to inspect:
- Differences in verdicts.
- Differences in evidence citations.
- Differences in rationale.
- Changes in output formatting.

## 12.3 Evaluation dashboard

The evaluation section communicates:
- Macro-F1 results.
- Classification behaviour.
- Known-source versus unseen-source performance.
- Missed attack families.
- Evidence accuracy.
- Output-format reliability.

The application uses actual experiment results rather than fabricated predictions.

## 12.4 Dataset and research pages

The research interface exposes information about:
- Dataset composition.
- Frozen splits.
- Dataset auditing.
- Attack-family distribution.
- Log-source distribution.
- Data-quality checks.
- Leakage-audit findings.

## 12.5 Testing

The development record reported:
- 80 backend tests passing.
- 8 web tests passing.
- Type checking successful.
- Production build successful.
- 11 application pages loading during desktop and mobile checks.

The final local sign-in and synthetic-log analysis workflow still requires confirmation unless a later test record establishes that it passed.

---

# 13. Deployment

The application was prepared for deployment through Render.

Reported application URL:

https://sentinelai-y57d.onrender.com

The deployment configuration and final public accessibility should be checked before treating this URL as a permanently available production service.

The application remains a research demonstration.

A successful web deployment does not make the model suitable for real security operations.

---

# 14. Model Hosting and Reproducibility

## 14.1 Hugging Face

The LoRA adapter and supporting documentation were uploaded to Hugging Face.

The repository contains:
- Model adapter.
- Model configuration.
- Training configuration.
- Evaluation results.
- Prompt definition.
- Checksum information.
- Model card.

## 14.2 Kaggle

The Kaggle model repository is:

https://www.kaggle.com/models/amberleya/sentinelai-qwen3-5-2b-lora

The training and evaluation work was performed using Kaggle GPU resources.

The exact public visibility and downloadable artifacts should be rechecked when preparing a final submission.

## 14.3 GitHub

The source repository is:

https://github.com/amberley25/SentinelAI

The repository contains the application, research code, data-audit documentation and experiment results.

The original repository and project history used the name SentinelAI. The public-facing project name was subsequently changed to SECANIVE.

The rename should be applied consistently to the repository documentation and application branding without changing the historical experiment records.

---

# 15. Important Research Findings

The project produced several important findings.

### Finding 1: Dataset quality matters

A model can exploit shortcuts in an evaluation dataset.

Dataset auditing is necessary before trusting high evaluation scores.

### Finding 2: Fine-tuning improves task performance

The fine-tuned model substantially improved familiar-source Macro-F1 and structured-output compliance.

### Finding 3: Structured output is not the same as correct reasoning

A model can produce perfectly valid JSON and still make incorrect security decisions.

### Finding 4: Generalisation remains difficult

The model struggled with attack families and log sources that were unfamiliar during training.

### Finding 5: Automated data refinement requires validation

The Adaptive Data experiment demonstrated that automated refinement can introduce substantial label changes and should be checked before use.

### Finding 6: Human verification remains necessary

Evidence citations make model outputs easier to inspect, but the citations themselves can be incorrect.

Human analysts must independently validate important findings.

---

# 16. Limitations

SECANIVE has several important limitations.

1. It was evaluated on synthetic security data.
2. It has not been validated in a real enterprise security environment.
3. Performance on familiar attack families does not establish broad threat-detection ability.
4. Performance on unseen attack families was poor.
5. Evidence citations are not always accurate.
6. The dataset contains correlations that may be exploited by models.
7. The model's output should not be treated as a definitive security verdict.
8. Real-world logs may contain more complex formats and behaviours than the research dataset.
9. The current model is not a substitute for established security monitoring and incident-response systems.

---

# 17. Future Scope

The next research phase should focus on improving generalisation and reliability rather than simply increasing familiar-source scores.

Potential improvements include:

### 17.1 Broader dataset coverage
- Add more diverse attack families.
- Include more log sources.
- Introduce realistic variations in event sequences.
- Evaluate on independently collected datasets.

### 17.2 Better generalisation testing
- Hold out entire attack families.
- Hold out entire log-source categories.
- Test different operating environments.
- Maintain strict separation between training and test data.

### 17.3 Evidence verification
- Validate whether cited lines actually support each verdict.
- Measure evidence precision and recall.
- Introduce stronger checks for unsupported conclusions.

### 17.4 Improved uncertainty handling
- Improve insufficient-evidence classification.
- Investigate confidence calibration.
- Test whether the model knows when it cannot make a reliable decision.

### 17.5 Human-in-the-loop investigation
- Allow analysts to review model suggestions.
- Support investigation notes.
- Preserve decision history.
- Make it easier to trace conclusions back to original log events.

### 17.6 Production-readiness research
Before any real-world deployment, the project would need:
- Security testing.
- Authentication and access-control reviews.
- Privacy controls.
- Audit logging.
- Performance and reliability testing.
- Validation on representative real-world datasets.
- Formal human-oversight procedures.

---

# 18. Project Summary

SECANIVE began with a simple idea: cybersecurity AI should provide evidence, not just predictions.

The project evolved into a complete research workflow involving dataset auditing, model fine-tuning, comparative evaluation, data analysis and a web application.

The fine-tuned model showed substantial improvements on familiar data, but the unseen-attack evaluation exposed a major generalisation weakness.

The project also demonstrated the importance of rejecting unreliable automated data refinement rather than using it simply to improve experimental results.

Its most important contribution is not a claim that cybersecurity detection has been solved.

It is an investigation into how evidence, uncertainty, dataset quality and generalisation affect the reliability of AI-assisted security analysis.

**SECANIVE: Evidence-driven cybersecurity intelligence, designed to make AI decisions inspectable.**

---

# 19. Key Technical Glossary

| Term | Meaning |
|---|---|
| Cybersecurity | Protecting computer systems, networks and data from digital threats. |
| Security log | A record of an event occurring in a computer system. |
| Log window | A short group of related log lines supplied for analysis. |
| LLM | Large Language Model, an AI model trained to understand and generate text. |
| Qwen3.5-2B | The pretrained language model used in this project. |
| Fine-tuning | Further training a pretrained model for a particular task. |
| LoRA | A parameter-efficient technique for fine-tuning models. |
| JSON | A structured data format used to represent model responses. |
| Macro-F1 | The average F1 score across classes, treating each class equally. |
| Precision | The proportion of positive predictions that are correct. |
| Recall | The proportion of actual positive cases that are detected. |
| Generalisation | The ability to perform well on data not encountered during training. |
| Data leakage | Unintended access to information that should not be available during training or prediction. |
| Dataset shortcut | A superficial pattern that makes prediction easier without learning the intended task. |
| In-domain evaluation | Testing on data from familiar sources or distributions. |
| Out-of-domain evaluation | Testing on data from different sources or distributions. |
| Attack family | A category of related attack behaviours. |
| Evidence grounding | Supporting a conclusion with identifiable information from the input. |
| LoRA adapter | The learned parameter update used alongside the original pretrained model. |
| Human-in-the-loop | A workflow in which people review or approve AI-generated outputs. |

---

# 20. Important Project Records

| Resource | Location |
|---|---|
| Source code | https://github.com/amberley25/SentinelAI |
| Model | https://huggingface.co/Amby123/sentinelai-qwen3.5-2b-lora |
| Kaggle model | https://www.kaggle.com/models/amberleya/sentinelai-qwen3-5-2b-lora |
| Deployed application | https://sentinelai-y57d.onrender.com |
| Original dataset | https://huggingface.co/datasets/auren-research/astraea-unified-threat |

**Documentation note:** The research and experiment details in this document reflect the project records available during preparation. Any subsequent changes to the project name, repository, deployment, model files or evaluation results should be reconciled with the latest committed files before this document is treated as the final authoritative technical report.
