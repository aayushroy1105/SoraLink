
"""Initialize and seed SoraLink demo data.

Run:
    python seed_db.py

Demo passenger invitations are intended only for local development.
Set SORALINK_DEMO_SEED=0 to disable demo invitation creation.
"""

from __future__ import annotations

import hashlib
import os
import time

from soralink.database import get_db, transaction



# Demo-only invitation codes. Never use these for a public deployment.
DEMO_INVITES = {
    "12A": "DEMO-12A",
    "12B": "DEMO-12B",
    "12C": "DEMO-12C",
    "14A": "DEMO-14A",
    "14B": "DEMO-14B",
    "18A": "0000",
    "32D": "DEMO-32D",
}

def hash_invite_code(code: str) -> str:
    """Match the SHA-256 hashing method used by the authentication service."""
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def now_ms() -> int:
    """Return UTC Unix time in milliseconds."""
    return time.time_ns() // 1_000_000


def seed_seat_invites() -> int:
    """Insert or reactivate demo seat invitations without duplicating rows."""
    if os.environ.get("SORALINK_DEMO_SEED", "1").strip() == "0":
        print("Demo invitation seeding is disabled.")
        return 0

    timestamp = now_ms()
    inserted_or_updated = 0

    with get_db() as connection:
        with transaction(connection):
            for seat_label, invite_code in DEMO_INVITES.items():
                connection.execute(
                    """
                    INSERT INTO seat_invites (
                        seat_label, invite_code_hash, is_active, created_at_ms
                    )
                    VALUES (?, ?, 1, ?)
                    ON CONFLICT(seat_label) DO UPDATE SET
                        invite_code_hash = excluded.invite_code_hash,
                        is_active = 1
                    """,
                    (
                        seat_label,
                        hash_invite_code(invite_code),
                        timestamp,
                    ),
                )
                inserted_or_updated += 1

    return inserted_or_updated
