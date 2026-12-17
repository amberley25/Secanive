# SentinelAI website

Status (2026-12-15): all ten pages implemented. Dataset, audit, storage and threat views use **real**
data from `data/frozen`. Event analysis uses a **demo** rule-based analyzer. Models, training and
evaluation scores are **pending** until real runs exist. Every panel carries one of these badges.

## Architecture

```
web/  (React 19 + TypeScript + Vite + Tailwind 4 + Recharts)
  └─ browser calls same-origin /api only; holds no keys
      │  Vite dev/preview proxy  →  http://127.0.0.1:8000
src/sentinel/api/  (FastAPI)
  ├─ dataset.py    reads data/frozen/*.jsonl + manifest.json (read-only), git metadata, sha256 verify
  ├─ analyzer.py   demo rules: 17 audit templates, their redacted forms, generic heuristics
  ├─ indicators.py IP / email / hash / path / process / user / port extraction
  ├─ taxonomy.py   log-source buckets, ATT&CK mapping (SentinelAI's own reading)
  ├─ registry.py   models/registry.json, experiments/registry.json, results/<arm>/<split>.json
  ├─ db.py         analysis history: SQLite at var/sentinel.db (gitignored)
  └─ main.py       routes
supabase/migrations/  Postgres + RLS analyses table, applied to Supabase project "sentinelai" (2026-12-15)
```

| Concern | Where | Committed? |
|---|---|---|
| Frontend | `web/` | yes (no node_modules / dist) |
| Backend / API | `src/sentinel/api/` | yes |
| Raw dataset | `data/raw/` locally (gitignored); upstream on Hugging Face at the pinned revision | never |
| Frozen dataset | `data/frozen/` | yes, read-only in the app |
| Model storage | `models/registry.json` (metadata); weights external, never committed | metadata only |
| Experiment tracking | `experiments/registry.json` + `docs/experiment_log.md`; scores in `results/` | yes |
| App database | signed out: `var/sentinel.db` (SQLite); signed in: Supabase `public.analyses` (RLS, per user) | no |

### Why these choices
- **FastAPI in the existing Python package**: the API reuses `sentinel.schema`, `sentinel.eval.parse`
  and the audit's `twins.EVIDENT` rules directly, so the website and the experiment can never drift apart.
- **Same-origin `/api` proxy**: no backend URL, token or key is compiled into the frontend bundle.
- **SQLite locally, Supabase-ready**: the site works offline with zero setup. The migration adds
  per-user ownership and row-level security for when a hosted project is approved.
- **Demo analyzer reuses the dataset rules**: honest and explainable, but because those rules built
  the labels it agrees with them almost perfectly. That is not a benchmark and the UI says so.

## Accounts and database (Supabase)

- Project: `sentinelai` (ref `dwuqeobpzptygklklqjk`, region ap-south-1, free plan), created 2026-12-15 with the owner's approval.
- Migration `supabase/migrations/20261215000000_analyses.sql` applied: `public.analyses` with RLS so a user can
  select/insert/delete only rows where `user_id = auth.uid()`. Verified: an anonymous insert is refused
  (`42501 row-level security`), anonymous reads return nothing; security advisor reports no issues.
- Configure with a local, gitignored `.env`: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (see `.env.example`).
  The browser gets these at runtime from `GET /api/config`; nothing is compiled into the bundle. No
  service-role key is used anywhere, so the API cannot bypass RLS.
- Flow: the web app signs in with Supabase Auth (email + password) and sends the user's access token to the API,
  which forwards it to Supabase REST. Without a token the API uses the local SQLite store.
- Sign-up sends a confirmation email. The link may redirect to Supabase's default Site URL
  (localhost:3000) and show an error page there; the account is still confirmed. Return to the site and
  sign in. To fix the redirect, set Site URL / Redirect URLs to `http://localhost:8000` in the Supabase
  dashboard under Authentication, URL Configuration.

## Endpoints

`GET /api/health · /api/status · /api/config · /api/overview · /api/search?q=`
`GET /api/datasets · /api/datasets/{id} · …/distributions · …/windows · …/windows/{wid} · …/storage · …/manifest · …/audit · …/history`
`POST /api/datasets/{id}/verify` (recomputes sha256 + row counts)
`POST /api/analyze` (JSON `{text}`) · `POST /api/analyze/upload` (multipart, .log .txt .jsonl .json .csv, ≤ 1 MB, ≤ 400 lines, UTF-8)
`GET /api/analyses · /api/analyses/{id}` · `DELETE /api/analyses/{id}`
`GET /api/threats · /api/models · /api/experiments · /api/evaluation · /api/samples`
`POST /api/experiments/{id}/start` → always 403 (training disabled in the app)

Interactive API docs: http://localhost:8000/docs

## Run locally

Prerequisites: Python 3.10+ and Node 20+.

```bash
git clone https://github.com/amberley25/SentinelAI && cd SentinelAI
git checkout claude/project-thread-osuclj
pip install -r requirements.txt
(cd web && npm ci)
scripts/dev.sh            # API on :8000, web on :5173 (Windows: .\scripts\dev.ps1)
```

Open http://localhost:5173. The frozen data is in Git, so no download is needed.

**Python-only mode** (no Node; e.g. Windows with Smart App Control, which blocks Vite's unsigned
native binaries): the built site is committed in `web/dist` and the API serves it.
Run `scripts/serve.sh` or `.\scripts\serve.ps1` and open http://localhost:8000.
Rebuild `web/dist` with `cd web && npm run build` after frontend changes.

## Deploy (when approved)

Nothing has been deployed. Options, cheapest first:

1. **Single container**: `npm run build` in `web/`, serve `web/dist` and the API behind one reverse proxy
   (Caddy/nginx) mapping `/api` → uvicorn. Mount `data/frozen` read-only.
2. **Split**: static `web/dist` on any static host with a `/api` rewrite to the API host
   (Render/Fly/Railway running `uvicorn sentinel.api.main:app --host 0.0.0.0`). Set `SENTINEL_CORS_ORIGINS`.
3. **Supabase** is already set up (above). For a hosted deployment, add the deployed URL to Supabase Auth's
   Redirect URLs and set `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` on the API host.

Environment variables: `SENTINEL_DB_PATH`, `SENTINEL_CORS_ORIGINS`, `SENTINEL_MAX_UPLOAD_BYTES`,
`SENTINEL_MAX_UPLOAD_LINES`, `SENTINEL_API_URL` (Vite proxy target). No secrets are required.

## Testing report (2026-12-15)

| Suite | Command | Result |
|---|---|---|
| Existing data + leakage tests | `pytest` | 33 passed (unchanged) |
| API + Supabase store tests (`tests/test_api.py`, `tests/test_supabase_store.py`) | `pytest` | 24 passed |
| Frontend unit/component tests | `cd web && npm test` | 7 passed |
| Type check | `cd web && npx tsc -b` | clean |
| Production build | `cd web && npm run build` | ok |
| Browser smoke test (Playwright, 10 pages, desktop + mobile) | manual script | no console errors |

API tests cover: counts equal the manifest, sha256 verify, raw vs frozen vs external locations,
no credentials in the remote URL, gate ≤ 0.40 and zero leakage, search/filter/404/422, demo output is
labelled demo with no confidence and passes the contract, upload validation (type, binary, encoding,
size, bad JSONL), training start refused, no fabricated scores, and a fixture asserting the frozen files
are byte-identical before and after the whole suite.

## Known issues / next steps
- The demo-rule sweep flags 5 of 3,676 windows where Astraea "benign" context lines look malicious
  (`curl … | bash` in kubectl exec; an authorised red-team Mimikatz run). Data unchanged; worth a decision.
- Recharts makes the main bundle ~800 kB (234 kB gzipped); acceptable for a demo.
- Model inference endpoint is a placeholder until an evaluated model exists.

## Deploy a public copy on Render (free)

`render.yaml` in the repo root is a Render Blueprint. It runs the same single process as `scripts/serve.ps1`: FastAPI on `$PORT`, serving the committed `web/dist`, recorded results and `data/frozen`. No model, no GPU, no secrets.

1. Sign in at render.com with GitHub and allow access to `amberley25/SentinelAI`.
2. **New → Blueprint**, pick the repository, branch `main`. Render reads `render.yaml`.
3. It asks for `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Leave both empty to run without accounts, or paste the project URL and the *publishable* key (never a secret/service-role key).
4. **Apply**. The first build takes a few minutes; the site is then at `https://sentinelai-XXXX.onrender.com` (shown on the service page).

Behaviour on the hosted copy:
- `SENTINEL_PUBLIC_DEMO=1`: visitors who are not signed in get answers from the labelled demo analyzer, but **nothing is stored** and no one sees anyone else's logs.
- Free instances sleep after a period without traffic; the first visit after that takes about a minute to wake.
- If accounts are enabled, add the Render URL in Supabase → Authentication → URL Configuration (Site URL and Redirect URLs) so confirmation emails link back to the site.
- `autoDeploy: true`: every push to `main` redeploys.

Tested locally with the same Python (3.12) and `requirements-web.txt`: starts in ~4 s, ~150 MB memory, all pages and `/api/*` return 200.
