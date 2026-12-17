"""SentinelAI web API (FastAPI).

Reads committed dataset artefacts (data/frozen) read-only, serves the demo
analyzer, and records analysis history in a local SQLite database (or a
Supabase Postgres database, see supabase/migrations). It never trains,
publishes, or writes to data/.
"""
