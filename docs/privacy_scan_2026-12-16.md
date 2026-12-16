# Privacy and credential scan of the Adaption upload (2026-12-16)

**Timing, stated plainly:** the scan ran *after* the upload (upload 15:29 UTC, scan about 15:35 UTC). The upload followed Amber's approval on a decision card; her written safeguard list, which asked for the scan before upload, arrived about two minutes later.

**File scanned:** `sentinel_train_v1.jsonl` (2,000 rows), built from `data/frozen/train.jsonl` with columns `window_id`, `prompt` (user message), `completion` (template target). Adaption dataset id `3f56672c-fbab-4e2b-8d98-c10c8166a536`.

**Scope checks**
- All 2,000 `window_id`s start with `train-` and match `train.jsonl` in order; every prompt and completion equals the frozen row.
- 0 uploaded prompts appear in dev, test_id or test_ood.
- sha256 of all four frozen files match `data/frozen/manifest.json` after the upload.

**Pattern scan results (prompt + completion)**

| Pattern | Rows hit | Finding |
| --- | --- | --- |
| AWS keys, private keys, GitHub/HF/Slack tokens, JWTs, Bearer tokens, Adaption keys | 0 | none |
| password/secret/token/api_key = value | 10 | all `PWD=/home/admin` (working directory in sudo logs), not a password |
| 32-hex strings | 481 | `tenantId`, `hash_before/after`, `MD5` fields of synthetic logs |
| SSN, phone numbers | 0 | none |
| 13-16 digit numbers | 33 | NetFlow packet/byte counters (e.g. `TCP 9310 3565487 2951 SYN`), not card numbers |
| Email addresses | 1,568 | synthetic addresses such as `noreply_5765@secure-edge.click`; 1,682 distinct domains, none from consumer mail providers |
| Public IPv4 | 1,361 | synthetic addresses from the source dataset |

**Conclusion:** no credentials or real personal information found. All identifiers come from the public, synthetic Astraea Unified Threat Dataset (revision 763ec1eb).

**Credits:** balance 1,250 before and after upload and quote.
