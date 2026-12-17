# Adaption Visualize: screenshot guide

**Dataset:** open `sentinel_train_profile` in the Adaption app (dataset ID `ec7d7ba2-2f16-43dc-bf90-085bd86a3a77`, 2,000 rows, one row per **training** window; no dev or test data). Uploading it used no credits. If any Visualize step asks for credits, stop and do not confirm.

Save each screenshot into `docs/visualize/` with the filename given. The "expected" numbers were computed from the same CSV (`/mnt/project-files/sentinelai/visualize/sentinel_train_profile.csv`), so you can check the chart shows the real data. Only the screenshots you actually capture are evidence; this guide is not.

| # | Column(s) | Chart | Filename | Expected (from the CSV) | Conclusion it justifies |
|---|---|---|---|---|---|
| 1 | `verdict` | bar / distribution | `01_verdict_distribution.png` | benign 800, malicious 800, insufficient_evidence 400 | Training classes are balanced by design (2:2:1); the model cannot win by always guessing one class |
| 2 | `evidence_position` split or filtered by `verdict` | stacked bar | `02_evidence_position_by_verdict.png` | malicious: first 124, middle 537, last 139; insufficient: first 72, middle 254, last 74; benign: empty (no evidence line) | The decisive line is not always in the same place, so "pick the last line" does not work |
| 3 | `redacted_fields_in_window` by `verdict` | box plot or histogram | `03_redactions_by_verdict.png` | windows with at least one redaction: benign 79%, malicious 79%, insufficient 100%; mean redacted fields 2.2 / 2.2 / 3.7 | Decoy redactions appear in most benign and malicious windows, so "has a redaction" does not reveal insufficient evidence. Honest caveat: insufficient windows carry more redactions on average, a weak signal the model could still use |
| 4 | `evidence_source` and `attack_family` | bar | `04_sources_and_families.png` | sources (non-benign rows): windows_event 504, other_syslog 324, azure_iam 262, cron 71, sshd 39; 12 families, largest iam_graph_rw_grant 443 | Shows exactly what the model trained on: no EDR or Kubernetes sources (those are the unseen-source test), and an uneven family mix |
| 5 | `window_chars` by `verdict` | box plot / histogram | `05_window_length_by_verdict.png` | median characters: benign 994, insufficient 974, malicious 1,021; ranges overlap (about 370 to 1,775) | Window length does not give away the class |

If Visualize cannot draw a chart type, use the closest one it offers and note it in the filename (for example `03_redactions_by_verdict_histogram.png`). Then tell Claude which files you saved; `docs/visualize/README.md` will list only the captured ones.
