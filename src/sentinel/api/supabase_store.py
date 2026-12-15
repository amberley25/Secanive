"""Analysis history in Supabase, as the signed-in user.

Requests go to Supabase's REST API with the publishable key plus the user's
own access token, so Postgres row-level security decides what each user can
read and write (policies in supabase/migrations). The API never holds a
service-role key, so it cannot see or change other users' rows.
"""
from __future__ import annotations

import json

import httpx

COLS = "id,created_at,input_kind,filename,n_lines,n_windows,verdict,analyzer,mode"


class SupabaseError(RuntimeError):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


class SupabaseStore:
    kind = "supabase"

    def __init__(self, url: str, publishable_key: str, access_token: str, client: httpx.Client | None = None):
        self._base = url.rstrip("/") + "/rest/v1/analyses"
        self._h = {"apikey": publishable_key, "Authorization": f"Bearer {access_token}",
                   "Content-Type": "application/json"}
        self._c = client or httpx.Client(timeout=15)

    def _check(self, r: httpx.Response) -> httpx.Response:
        if r.status_code in (401, 403):
            raise SupabaseError(401, "Supabase rejected the session. Sign in again.")
        if r.status_code >= 400:
            try:
                msg = r.json().get("message") or r.text
            except (ValueError, json.JSONDecodeError):
                msg = r.text
            raise SupabaseError(502, f"Supabase error {r.status_code}: {msg[:200]}")
        return r

    def add(self, *, input_kind: str, filename: str | None, n_lines: int, windows: list[dict],
            verdict: str, analyzer: str, mode: str) -> dict:
        body = {"input_kind": input_kind, "filename": filename, "n_lines": n_lines, "n_windows": len(windows),
                "verdict": verdict, "analyzer": analyzer, "mode": mode, "result": windows}
        r = self._check(self._c.post(self._base, headers={**self._h, "Prefer": "return=representation"},
                                     params={"select": COLS}, json=body))
        return r.json()[0]

    def list(self, limit: int = 50, verdict: str | None = None) -> list[dict]:
        params = {"select": COLS, "order": "created_at.desc", "limit": str(limit)}
        if verdict:
            params["verdict"] = f"eq.{verdict}"
        return self._check(self._c.get(self._base, headers=self._h, params=params)).json()

    def get(self, aid: str) -> dict | None:
        rows = self._check(self._c.get(self._base, headers=self._h,
                                       params={"select": COLS + ",result", "id": f"eq.{aid}"})).json()
        if not rows:
            return None
        d = rows[0]
        d["windows"] = d.pop("result")
        return d

    def delete(self, aid: str) -> bool:
        r = self._check(self._c.delete(self._base, headers={**self._h, "Prefer": "return=representation"},
                                       params={"id": f"eq.{aid}"}))
        return bool(r.json())

    def counts(self) -> dict:
        rows = self.list(limit=1000)
        out: dict[str, int] = {}
        for r in rows:
            out[r["verdict"]] = out.get(r["verdict"], 0) + 1
        return out
