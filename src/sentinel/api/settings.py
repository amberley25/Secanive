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


def load_settings() -> Settings:
    root = Path(os.environ.get("SENTINEL_REPO_ROOT", REPO_ROOT))
    return Settings(
        repo_root=root,
        frozen_dir=root / "data" / "frozen",
        raw_dir=root / "data" / "raw",
        models_registry=root / "models" / "registry.json",
        experiments_registry=root / "experiments" / "registry.json",
        results_dir=root / "results",
        db_path=Path(os.environ.get("SENTINEL_DB_PATH", root / "var" / "sentinel.db")),
        max_upload_bytes=int(os.environ.get("SENTINEL_MAX_UPLOAD_BYTES", 1_000_000)),
        max_upload_lines=int(os.environ.get("SENTINEL_MAX_UPLOAD_LINES", 400)),
        cors_origins=tuple(
            o.strip() for o in os.environ.get(
                "SENTINEL_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
        ),
    )
