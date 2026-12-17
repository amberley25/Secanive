"""Paths and runtime settings. Everything is overridable by environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class Settings:
    repo_root: Path
    frozen_dir: Path
    raw_dir: Path
    models_registry: Path
    experiments_registry: Path
    results_dir: Path
    db_path: Path
    max_upload_bytes: int
    max_upload_lines: int
    cors_origins: tuple[str, ...]
    public_demo: bool = False
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None


def _load_dotenv(path: Path) -> None:
    """Minimal .env reader (KEY=VALUE lines). Real environment variables win. .env is gitignored."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def load_settings() -> Settings:
    root = Path(os.environ.get("SENTINEL_REPO_ROOT", REPO_ROOT))
    if not os.environ.get("SENTINEL_NO_DOTENV"):
        _load_dotenv(root / ".env")
    return Settings(
        repo_root=root,
        frozen_dir=root / "data" / "frozen",
        raw_dir=root / "data" / "raw",
        models_registry=root / "models" / "registry.json",
        experiments_registry=root / "experiments" / "registry.json",
        results_dir=Path(os.environ.get("SENTINEL_RESULTS_DIR", root / "results")),
        db_path=Path(os.environ.get("SENTINEL_DB_PATH", root / "var" / "sentinel.db")),
        max_upload_bytes=int(os.environ.get("SENTINEL_MAX_UPLOAD_BYTES", 1_000_000)),
        max_upload_lines=int(os.environ.get("SENTINEL_MAX_UPLOAD_LINES", 400)),
        cors_origins=tuple(
            o.strip() for o in os.environ.get(
                "SENTINEL_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
        ),
        # Publishable (client-safe) key only. Never put a service-role/secret key here.
        # Public deployment (e.g. Render): analyses by visitors who are not signed in are NOT stored,
        # so strangers never see each other's logs in a shared server database.
        public_demo=os.environ.get("SENTINEL_PUBLIC_DEMO", "").lower() in ("1", "true", "yes"),
        supabase_url=os.environ.get("SUPABASE_URL") or None,
        supabase_publishable_key=os.environ.get("SUPABASE_PUBLISHABLE_KEY") or None,
    )
