"""SupabaseStore against a mocked Supabase REST API: user token forwarded, RLS errors surfaced."""
from __future__ import annotations

import json

import httpx
import pytest

from sentinel.api.supabase_store import SupabaseError, SupabaseStore

ROW = {"id": "11111111-1111-1111-1111-111111111111", "created_at": "2026-12-15T00:00:00Z", "input_kind": "paste",
       "filename": None, "n_lines": 2, "n_windows": 1, "verdict": "benign", "analyzer": "demo-rules-v1", "mode": "demo"}


def make(handler):
    return SupabaseStore("https://x.supabase.co", "sb_publishable_test", "user-jwt",
                         client=httpx.Client(transport=httpx.MockTransport(handler)))


def test_add_and_list_forward_user_token():
    seen = []

    def h(req: httpx.Request):
        seen.append(req)
        assert req.headers["apikey"] == "sb_publishable_test"
        assert req.headers["authorization"] == "Bearer user-jwt"
        assert req.url.path == "/rest/v1/analyses"
        if req.method == "POST":
            body = json.loads(req.content)
            assert "user_id" not in body  # set by the database default auth.uid(), never by the client
            return httpx.Response(201, json=[ROW])
        return httpx.Response(200, json=[ROW])

    s = make(h)
    assert s.add(input_kind="paste", filename=None, n_lines=2, windows=[{}], verdict="benign",
                 analyzer="demo-rules-v1", mode="demo")["id"] == ROW["id"]
    assert s.list(limit=5, verdict="benign")[0]["verdict"] == "benign"
    assert seen[-1].url.params["verdict"] == "eq.benign"
    assert s.counts() == {"benign": 1}


def test_get_maps_result_to_windows_and_missing():
    s = make(lambda req: httpx.Response(200, json=[{**ROW, "result": [{"w": 1}]}]))
    assert s.get(ROW["id"])["windows"] == [{"w": 1}]
    assert make(lambda req: httpx.Response(200, json=[])).get(ROW["id"]) is None


def test_rls_rejection_is_401():
    s = make(lambda req: httpx.Response(401, json={"message": "JWT expired"}))
    with pytest.raises(SupabaseError) as e:
        s.list()
    assert e.value.status == 401
