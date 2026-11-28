"""Absolute paths shared by the application and model tools."""

import os
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = PACKAGE_ROOT.parents[1]
CATALOG_DIR = PROJECT_ROOT / "data" / "catalog"
DATABASE_DIR = PROJECT_ROOT / "data" / "database"
MODELS_DIR = PROJECT_ROOT / "models"


def configured_path(name: str, default: Path) -> Path:
    value = os.environ.get(name)
    return PROJECT_ROOT / Path(value).expanduser() if value else default
