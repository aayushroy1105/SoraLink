"""SQLite initialization, connection management, and transactions."""

from __future__ import annotations

import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator


from flask import current_app, has_app_context

from ..config.paths import DATABASE_DIR, configured_path

DEFAULT_DB_PATH = DATABASE_DIR / "soralink.db"
SCHEMA_PATH = Path(__file__).with_name("schema.sql")


def get_db_path() -> Path:
    """Return the configured database path."""
    if has_app_context():
        return current_app.config["DATABASE_PATH"]
    return configured_path("SORALINK_DB_PATH", DEFAULT_DB_PATH)


def get_connection() -> sqlite3.Connection:
    """Create a configured SQLite connection."""
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(
        str(db_path),
        timeout=20.0,
        isolation_level=None,
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 20000")
    return connection


@contextmanager
def get_db() -> Iterator[sqlite3.Connection]:
    """Yield a connection and always close it."""
    connection = get_connection()
    try:
        yield connection
    finally:
        connection.close()


def init_db() -> None:
    """Enable WAL mode and create tables and indexes from schema.sql."""
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)

    if not SCHEMA_PATH.is_file():
        raise FileNotFoundError(f"Database schema not found: {SCHEMA_PATH}")

    connection = get_connection()
    try:
        # journal_mode cannot be changed inside a transaction.
        connection.execute("PRAGMA journal_mode = WAL")
        schema = SCHEMA_PATH.read_text(encoding="utf-8")
        connection.executescript(schema)
        # Ensure backwards-compatible column pa_card_id exists on active_broadcasts
        cursor = connection.execute("PRAGMA table_info(active_broadcasts)")
        columns = {row["name"] for row in cursor.fetchall()}
        if "pa_card_id" not in columns:
            connection.execute("ALTER TABLE active_broadcasts ADD COLUMN pa_card_id TEXT")

        # Ensure backwards-compatible column request_id exists on voice_previews
        cursor = connection.execute("PRAGMA table_info(voice_previews)")
        columns = {row["name"] for row in cursor.fetchall()}
        if "request_id" not in columns:
            connection.execute("ALTER TABLE voice_previews ADD COLUMN request_id TEXT")

        # Lock before checking so simultaneous startups cannot add columns twice.
        connection.execute("BEGIN IMMEDIATE")
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(requests)")}
        if "notes" not in columns:
            connection.execute("ALTER TABLE requests ADD COLUMN notes TEXT")
        if "crew_reply_id" not in columns:
            connection.execute("ALTER TABLE requests ADD COLUMN crew_reply_id TEXT")
        connection.commit()
    finally:
        connection.close()


@contextmanager
def transaction(
    connection: sqlite3.Connection,
    *,
    immediate: bool = False,
) -> Iterator[sqlite3.Connection]:
    """Run statements atomically, rolling back if an error occurs."""
    connection.execute("BEGIN IMMEDIATE" if immediate else "BEGIN")
    try:
        yield connection
    except Exception:
        connection.rollback()
        raise
    else:
        connection.commit()


def now_ms() -> int:
    """Return the current UTC Unix timestamp in milliseconds."""
    return time.time_ns() // 1_000_000
