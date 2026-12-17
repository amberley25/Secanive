"""Application database: analysis history.

Local default is SQLite (var/sentinel.db, gitignored). The same table exists
as a Supabase/Postgres migration in supabase/migrations with row-level
security, so the store can move to Supabase without changing the API shape.
Uploaded log text is kept only in this local database, never sent anywhere.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS analyses (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    input_kind TEXT NOT NULL CHECK (input_kind IN ('paste', 'upload', 'dataset_window')),
    filename TEXT,
    n_lines INTEGER NOT NULL,
    n_windows INTEGER NOT NULL,
    verdict TEXT NOT NULL,
    analyzer TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('demo', 'model')),
    result_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS analyses_created_at ON analyses (created_at DESC);
"""


class AnalysisStore:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._conn.executescript(SCHEMA)

    def add(self, *, input_kind: str, filename: str | None, n_lines: int, windows: list[dict],
            verdict: str, analyzer: str, mode: str) -> dict:
        row = {
            "id": str(uuid.uuid4()),
            "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "input_kind": input_kind, "filename": filename, "n_lines": n_lines, "n_windows": len(windows),
            "verdict": verdict, "analyzer": analyzer, "mode": mode,
        }
        with self._lock:
            self._conn.execute(
                "INSERT INTO analyses VALUES (:id,:created_at,:input_kind,:filename,:n_lines,:n_windows,:verdict,"
                ":analyzer,:mode,:result_json)", {**row, "result_json": json.dumps(windows)})
            self._conn.commit()
        return row

    def list(self, limit: int = 50, verdict: str | None = None) -> list[dict]:
        sql = "SELECT id,created_at,input_kind,filename,n_lines,n_windows,verdict,analyzer,mode FROM analyses"
        args: list = []
        if verdict:
            sql += " WHERE verdict = ?"
            args.append(verdict)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(limit)
        with self._lock:
            return [dict(r) for r in self._conn.execute(sql, args)]

    def get(self, aid: str) -> dict | None:
        with self._lock:
            r = self._conn.execute("SELECT * FROM analyses WHERE id = ?", (aid,)).fetchone()
        if not r:
            return None
        d = dict(r)
        d["windows"] = json.loads(d.pop("result_json"))
        return d

    def delete(self, aid: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM analyses WHERE id = ?", (aid,))
            self._conn.commit()
        return cur.rowcount > 0

    def counts(self) -> dict:
        with self._lock:
            rows = self._conn.execute("SELECT verdict, COUNT(*) n FROM analyses GROUP BY verdict").fetchall()
        return {r["verdict"]: r["n"] for r in rows}
