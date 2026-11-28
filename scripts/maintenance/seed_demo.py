"""Initialize the configured local database and seed demo invitations."""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from soralink.database import init_db
from soralink.database.seed import DEMO_INVITES, seed_seat_invites


def main() -> int:
    """Initialize the schema and seed local demo invitations."""
    try:
        init_db()
        count = seed_seat_invites()
    except Exception as exc:
        print(f"Seed failed: {exc}", file=sys.stderr)
        return 1

    print("SoraLink database initialized successfully.")
    print(f"Demo seat invitations prepared: {count}")

    if count:
        print("\nLocal demo passenger login codes:")
        for seat_label, invite_code in DEMO_INVITES.items():
            print(f"  Seat {seat_label}: {invite_code}")

    if os.environ.get("SORALINK_CREW_CODE"):
        print("\nCrew login is configured through SORALINK_CREW_CODE.")
    else:
        print(
            "\nCrew login is not configured. Set SORALINK_CREW_CODE "
            "in the server environment before testing crew authentication."
        )

    print("\nThese demo credentials are for local testing only.")
    return 0


if __name__ == "__main__":
    load_dotenv(ROOT / ".env", interpolate=False)
    raise SystemExit(main())
