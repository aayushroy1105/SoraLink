"""Canonical intent catalog and its domain validation rules."""

from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

from .config.paths import CATALOG_DIR, configured_path

DEFAULT_INTENTS_PATH = CATALOG_DIR / "intents.json"

REQUIRED_INTENT_IDS: tuple[str, ...] = (
    "medical_help",
    "accessibility_assist",
    "safety_concern",
    "motion_sickness",
    "water_request",
    "blanket_request",
    "pillow_request",
    "bag_help",
    "headphone_request",
    "meal_inquiry",
    "tea_coffee",
    "lavatory_assist",
    "seat_issue",
    "customs_form",
    "baby_care",
)
URGENT_IDS: frozenset[str] = frozenset(REQUIRED_INTENT_IDS[:4])
VALID_PRIORITIES = frozenset({"URGENT", "ROUTINE"})

#: Rule-based attribute vocabulary. Validated against ``allowed_attributes`` at
#: contract-load time, so the catalog stays the single source of truth.
ATTRIBUTE_CUES: dict[str, dict[str, dict[str, tuple[str, ...]]]] = {
    "water_request": {
        "temperature": {
            "COLD": ("cold", "ice", "iced", "chilled", "thanda", "thandi", "ठंडा", "ਠੰਡਾ"),
            "ROOM": ("room temperature", "room temp", "normal", "regular", "plain"),
            "WARM": ("warm", "hot", "garam", "lukewarm", "गरम", "ਗਰਮ"),
        }
    },
    "meal_inquiry": {
        "dietary": {
            "VEG": ("veg", "vegetarian", "vegan", "jain", "shakahari", "शाकाहारी", "ਸ਼ਾਕਾਹਾਰੀ"),
            "NON_VEG": (
                "non veg", "non-veg", "nonveg", "chicken", "mutton", "fish",
                "egg", "meat", "मटन", "ਚਿਕਨ",
            ),
            "SNACK": (
                "snack", "snacks", "sandwich", "noodles", "chips", "biscuit",
                "cookie", "namkeen", "स्नैक",
            ),
        }
    },
}

_CONTRACT_CACHE: dict[str, Any] | None = None
_CONTRACT_LOCK = threading.Lock()


def _intents_path(path: str | os.PathLike[str] | None = None) -> Path:
    if path is not None:
        return Path(path)
    return configured_path("SORALINK_INTENTS_PATH", DEFAULT_INTENTS_PATH)


def _validate_contract(contract: Any, source: Path) -> dict[str, Any]:
    if not isinstance(contract, dict) or not isinstance(contract.get("intents"), list):
        raise ValueError(f"{source}: expected an object with an 'intents' list")

    intents: list[dict[str, Any]] = contract["intents"]
    seen: set[str] = set()
    for entry in intents:
        if not isinstance(entry, dict):
            raise ValueError(f"{source}: every intent must be an object")
        intent_id = entry.get("intent_id")
        if not isinstance(intent_id, str) or not intent_id:
            raise ValueError(f"{source}: intent with missing/invalid 'intent_id'")
        if intent_id in seen:
            raise ValueError(f"{source}: duplicate intent_id '{intent_id}'")
        seen.add(intent_id)

    missing = [i for i in REQUIRED_INTENT_IDS if i not in seen]
    unknown = sorted(seen - set(REQUIRED_INTENT_IDS))
    if missing:
        raise ValueError(f"{source}: missing required intent_id(s): {', '.join(missing)}")
    if unknown:
        raise ValueError(f"{source}: unknown intent_id(s) outside the frozen set: {', '.join(unknown)}")

    for entry in intents:
        intent_id = entry["intent_id"]
        priority = entry.get("priority")
        if priority not in VALID_PRIORITIES:
            raise ValueError(f"{source}: intent '{intent_id}' has invalid priority {priority!r}")
        expected_priority = "URGENT" if intent_id in URGENT_IDS else "ROUTINE"
        if priority != expected_priority:
            raise ValueError(
                f"{source}: intent '{intent_id}' must have priority {expected_priority!r}, "
                f"got {priority!r}"
            )

        labels = entry.get("labels")
        if not isinstance(labels, dict) or not all(
            isinstance(labels.get(loc), str) and labels[loc].strip()
            for loc in ("en", "ja", "hi", "pa")
        ):
            raise ValueError(f"{source}: intent '{intent_id}' is missing en/ja/hi/pa labels")

        attributes = entry.get("allowed_attributes")
        if not isinstance(attributes, dict):
            raise ValueError(f"{source}: intent '{intent_id}' has invalid allowed_attributes")
        for key, values in attributes.items():
            if not isinstance(key, str) or not isinstance(values, list) or not values:
                raise ValueError(f"{source}: intent '{intent_id}' attribute '{key}' must be a non-empty list")
            if not all(isinstance(v, str) and v.isupper() for v in values):
                raise ValueError(
                    f"{source}: intent '{intent_id}' attribute '{key}' values must be uppercase strings"
                )

        examples = entry.get("training_examples")
        if not isinstance(examples, list) or len(examples) < 10:
            raise ValueError(
                f"{source}: intent '{intent_id}' needs at least 10 training_examples (got "
                f"{len(examples) if isinstance(examples, list) else 'none'})"
            )
        if not isinstance(entry.get("urgent_keywords", []), list):
            raise ValueError(f"{source}: intent '{intent_id}' urgent_keywords must be a list")

    return contract


def load_intent_contract(path: str | os.PathLike[str] | None = None, *, refresh: bool = False) -> dict[str, Any]:
    """Load and validate the frozen intent catalog. Raises ValueError if invalid."""
    global _CONTRACT_CACHE
    source = _intents_path(path)
    with _CONTRACT_LOCK:
        if _CONTRACT_CACHE is not None and not refresh and path is None:
            return _CONTRACT_CACHE
        if not source.exists():
            raise ValueError(f"intent catalog not found: {source}")
        try:
            raw = json.loads(source.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{source}: invalid JSON ({exc})") from exc
        contract = _validate_contract(raw, source)
        # Fail fast if the attribute rules drift away from the catalog.
        for intent_id, spec in ATTRIBUTE_CUES.items():
            declared = contract_intent(contract, intent_id)["allowed_attributes"]
            for attr, value_cues in spec.items():
                if attr not in declared:
                    raise ValueError(f"{source}: extractor uses undeclared attribute '{attr}' for {intent_id}")
                illegal = set(value_cues) - set(declared[attr])
                if illegal:
                    raise ValueError(
                        f"{source}: extractor uses undeclared values {sorted(illegal)} "
                        f"for {intent_id}.{attr}"
                    )
        if path is None:
            _CONTRACT_CACHE = contract
        return contract


def contract_intent(contract: dict[str, Any], intent_id: str) -> dict[str, Any]:
    for entry in contract["intents"]:
        if entry["intent_id"] == intent_id:
            return entry
    raise KeyError(intent_id)


def load_intent_catalog(
    catalog_path: str | os.PathLike[str] | None = None,
) -> list[dict[str, Any]]:
    """Expose the validated AI contract in the format expected by the HTTP routes."""
    contract = load_intent_contract(catalog_path)
    catalog: list[dict[str, Any]] = []

    for entry in contract["intents"]:
        labels = entry.get("labels") or {}
        catalog.append({
            **entry,
            "id": entry["intent_id"],
            "label": labels.get("en") or entry["intent_id"],
            "priority": entry["priority"].lower(),
        })

    return catalog
