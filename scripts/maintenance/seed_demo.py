"""Initialize the configured local database and seed demo invitations."""

import argparse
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reactivate", action="store_true", help="Reactivate existing mapped invitations in this demo database")
    args = parser.parse_args()
    try:
        init_db()
        count = seed_seat_invites(reactivate=args.reactivate)
    except Exception as exc:
        print(f"Seed failed: {exc}", file=sys.stderr)
        return 1

    print("SoraLink database initialized successfully.")
    print(f"Demo invitations added or reactivated: {count}")

    if count:
        print("\nStandard demo codes (existing seat credentials are preserved):")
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
