"""Seat labels for the simulated cabin shared with the frontend."""

import json

from soralink.config.paths import CATALOG_DIR

_LAYOUT = json.loads((CATALOG_DIR / "cabin.json").read_text(encoding="utf-8"))
CABIN_SEATS = tuple(
    f"{row}{letter}"
    for row in range(1, _LAYOUT["rowCount"] + 1)
    for group in _LAYOUT["seatGroups"]
    for letter in group
)
