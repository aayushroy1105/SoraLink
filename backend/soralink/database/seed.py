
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

from soralink.cabin import CABIN_SEATS
from soralink.database import get_db, transaction



# Demo-only invitation codes. Never use these for a public deployment.
DEMO_INVITES = {seat: "0000" if seat == "18A" else f"DEMO-{seat}" for seat in CABIN_SEATS}


def hash_invite_code(code: str) -> str:
    """Match the SHA-256 hashing method used by the authentication service."""
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def now_ms() -> int:
    """Return UTC Unix time in milliseconds."""
    return time.time_ns() // 1_000_000


def seed_seat_invites(*, reactivate: bool = False) -> int:
    """Add missing demo invitations and optionally reactivate mapped seats without changing codes."""
    if os.environ.get("SORALINK_DEMO_SEED", "1").strip() == "0":
        print("Demo invitation seeding is disabled.")
        return 0

    timestamp = now_ms()
    changed = 0

    with get_db() as connection:
        with transaction(connection, immediate=True):
            for seat_label, invite_code in DEMO_INVITES.items():
                result = connection.execute(
                    """
                    INSERT INTO seat_invites (
                        seat_label, invite_code_hash, is_active, created_at_ms
                    )
                    VALUES (?, ?, 1, ?)
                    ON CONFLICT(seat_label) DO UPDATE SET is_active = 1
                    WHERE ? AND seat_invites.is_active = 0
                    """,
                    (
                        seat_label,
                        hash_invite_code(invite_code),
                        timestamp,
                        reactivate,
                    ),
                )
                changed += result.rowcount

    return changed
