from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DATA_DIR = REPO_ROOT / "data"
DEFAULT_DB_PATH = DEFAULT_DATA_DIR / "olist.duckdb"
KAGGLE_DATASET_SLUG = "olistbr/brazilian-ecommerce"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    raw_dir: Path
    frontend_dist_dir: Path
    cors_origins: tuple[str, ...]


def load_settings() -> Settings:
    db_env = os.environ.get("OLIST_DB_PATH")
    raw_env = os.environ.get("OLIST_RAW_DIR")
    db_path = Path(db_env) if db_env else DEFAULT_DB_PATH
    raw_dir = Path(raw_env) if raw_env else DEFAULT_DATA_DIR / "raw"
    return Settings(
        db_path=db_path,
        raw_dir=raw_dir,
        frontend_dist_dir=REPO_ROOT / "frontend" / "dist",
        cors_origins=(
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ),
    )
