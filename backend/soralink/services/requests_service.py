"""Request validation, persistence, queue ordering, and lifecycle."""

from __future__ import annotations

import json
import sqlite3
import time
import uuid
from contextlib import nullcontext
from typing import Any

from soralink.config.paths import CATALOG_DIR
from soralink.database import get_db, transaction


INTENTS_PATH = CATALOG_DIR / "intents.json"
CREW_RESPONSES_PATH = CATALOG_DIR / "crew_responses.json"

VALID_STATUSES = {"PENDING", "ACKNOWLEDGED", "COMPLETED", "CANCELLED"}
MAX_NOTE_LENGTH = 120


class RequestServiceError(Exception):
    """Base exception for request-service failures."""


class InvalidIntentError(RequestServiceError):
    """The supplied intent ID is not in the canonical catalog."""


class InvalidNotesError(RequestServiceError):
    """The supplied note cannot be stored as request text."""


class InvalidCrewReplyError(RequestServiceError):
    """The reply is unknown or scoped to another intent."""


class RequestNotFoundError(RequestServiceError):
    """The requested record does not exist or is not accessible."""


class InvalidTransitionError(RequestServiceError):
    """The requested lifecycle transition is not allowed."""


class DuplicateActiveRequestError(RequestServiceError):
    """An active request for this seat and intent already exists."""


class IdempotencyConflictError(RequestServiceError):
    """The idempotency key was previously used for a different request."""


def now_ms() -> int:
    """Return UTC Unix time in milliseconds."""
    return time.time_ns() // 1_000_000



def load_intent_catalog() -> dict[str, dict[str, Any]]:
    """Load and validate the canonical intent catalog."""
    if not INTENTS_PATH.is_file():
        raise RuntimeError(f"Intent catalog not found: {INTENTS_PATH}")

    try:
        payload = json.loads(INTENTS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError("Unable to read the intent catalog") from exc

    intents = payload.get("intents")
    if not isinstance(intents, list):
        raise RuntimeError("Intent catalog must contain an intents list")

    catalog: dict[str, dict[str, Any]] = {}

    for item in intents:
        if not isinstance(item, dict):
            raise RuntimeError("Each intent must be a JSON object")

        # Support the AI branch's frozen catalog schema and the
        # backend's existing normalized schema.
        intent_id = item.get("id") or item.get("intent_id")
        priority = item.get("priority")

        if not isinstance(intent_id, str) or not intent_id:
            raise RuntimeError("Every intent must have a non-empty ID")

        if isinstance(priority, str):
            priority = priority.lower()

        if priority not in {"urgent", "routine"}:
            raise RuntimeError(f"Invalid priority for intent: {intent_id}")

        if intent_id in catalog:
            raise RuntimeError(f"Duplicate intent ID: {intent_id}")

        normalized = {
            **item,
            "id": intent_id,
            "priority": priority,
            "label": item.get("label")
            or item.get("labels", {}).get("en", intent_id),
        }
        catalog[intent_id] = normalized

    return catalog



def load_crew_responses() -> dict[str, dict[str, Any]]:
    """Load the canonical crew responses dictionary."""
    if not CREW_RESPONSES_PATH.is_file():
        return {}
    try:
        data = json.loads(CREW_RESPONSES_PATH.read_text(encoding="utf-8"))
        return data.get("responses", {})
    except (OSError, json.JSONDecodeError):
        return {}


def validate_intent(intent_id: str) -> dict[str, Any]:
    """Return a canonical intent or reject an unknown ID."""
    if not isinstance(intent_id, str) or not intent_id:
        raise InvalidIntentError("A valid intent ID is required")

    intent = load_intent_catalog().get(intent_id)
    if intent is None:
        raise InvalidIntentError("Unknown intent ID")

    return intent


def _require_passenger(session: dict[str, Any]) -> tuple[str, str]:
    """Return passenger session ID and seat after checking authorization."""
    if session.get("role") != "passenger":
        raise PermissionError("Only passengers can submit this request")

    session_id = session.get("id")
    seat_label = session.get("seat_label")

    if not isinstance(session_id, str) or not session_id:
        raise PermissionError("Invalid passenger session")

    if not isinstance(seat_label, str) or not seat_label:
        raise PermissionError("Passenger session has no assigned seat")

    return session_id, seat_label


def _require_crew(session: dict[str, Any]) -> str:
    """Return the crew session ID after checking authorization."""
    if session.get("role") != "crew":
        raise PermissionError("Crew authorization is required")

    session_id = session.get("id")
    if not isinstance(session_id, str) or not session_id:
        raise PermissionError("Invalid crew session")

    return session_id


def _request_from_row(row: sqlite3.Row | dict[str, Any]) -> dict[str, Any]:
    """Convert a SQLite row to a plain dictionary matching contract conventions."""
    item = dict(row)
    item["request_id"] = item.get("id")
    item["created_at"] = item.get("created_at_ms")
    item["updated_at"] = item.get("updated_at_ms")
    item["acknowledged_at"] = item.get("acknowledged_at_ms")
    item["completed_at"] = item.get("completed_at_ms")

    if item.get("crew_reply_id"):
        reply = load_crew_responses().get(item["crew_reply_id"], {})
        messages = reply.get("messages", {})
        item["crew_reply_text_en"] = messages.get("en")
        item["crew_reply_text_ja"] = messages.get("ja")

    # Priority in uppercase for API response envelope
    if "priority" in item and isinstance(item["priority"], str):
        item["priority"] = item["priority"].upper()

    intent_id = item.get("intent_id")
    if intent_id:
        try:
            catalog = load_intent_catalog()
            intent = catalog.get(intent_id)
            if intent:
                item["label"] = intent.get("label")
                item["labels"] = {
                    "en": intent.get("label", ""),
                }
        except Exception:
            pass

    return item


def create_request(
    passenger_session: dict[str, Any],
    intent_id: str,
    client_request_id: str | None = None,
    *,
    notes: str | None = None,
    connection: sqlite3.Connection | None = None,
    max_note_length: int = MAX_NOTE_LENGTH,
) -> dict[str, Any]:
    """Create a visual/typed passenger request with deduplication and idempotency.

    Seat and role come from the authenticated session, not the request body.
    Priority is loaded from the canonical intent catalog.
    Returns request dictionary with 'was_created': True if newly inserted, False if deduplicated/idempotent.
    """
    session_id, seat_label = _require_passenger(passenger_session)
    intent = validate_intent(intent_id)
    if notes is not None:
        if not isinstance(notes, str):
            raise InvalidNotesError("notes must be a string or null")
        notes = notes.strip() or None
        if notes is not None:
            if len(notes) > max_note_length:
                raise InvalidNotesError(f"notes must be at most {max_note_length} characters")
            if "\x00" in notes or any("\ud800" <= char <= "\udfff" for char in notes):
                raise InvalidNotesError("notes must contain valid text")
    priority = intent["priority"]  # 'urgent' or 'routine' for DB CHECK constraint
    timestamp = now_ms()
    request_id = str(uuid.uuid4())

    owns_transaction = connection is None
    with (get_db() if owns_transaction else nullcontext(connection)) as connection:
        try:
            # Acquire the write lock before reading to avoid a failed WAL snapshot upgrade.
            with (transaction(connection, immediate=True) if owns_transaction else nullcontext()):
                # Confirm the session is still active in the database.
                active_session = connection.execute(
                    """
                    SELECT id
                    FROM sessions
                    WHERE id = ?
                      AND role = 'passenger'
                      AND seat_label = ?
                      AND revoked_at_ms IS NULL
                      AND expires_at_ms > ?
                    """,
                    (session_id, seat_label, timestamp),
                ).fetchone()

                if active_session is None:
                    raise PermissionError("Passenger session is no longer active")

                # 1. Idempotency key validation if client_request_id was provided
                if client_request_id:
                    existing_events = connection.execute(
                        """
                        SELECT re.request_id, re.details_json, r.*
                        FROM request_events re
                        JOIN requests r ON re.request_id = r.id
                        WHERE re.actor_session_id = ?
                          AND re.event_type = 'CREATED'
                        """,
                        (session_id,),
                    ).fetchall()

                    for ev in existing_events:
                        try:
                            details = json.loads(ev["details_json"])
                        except (TypeError, json.JSONDecodeError):
                            details = {}
                        if details.get("client_request_id") == client_request_id:
                            if ev["intent_id"] == intent_id:
                                # Idempotent replay of original request
                                result = _request_from_row(ev)
                                result["was_created"] = False
                                return result
                            else:
                                # Conflicting reuse of idempotency key for different request
                                raise IdempotencyConflictError(
                                    "Idempotency key has already been used for a different request"
                                )

                # 2. Active-request deduplication: check for active request for same seat & intent
                existing = connection.execute(
                    """
                    SELECT *
                    FROM requests
                    WHERE seat_label = ?
                      AND intent_id = ?
                      AND status IN ('PENDING', 'ACKNOWLEDGED')
                    """,
                    (seat_label, intent_id),
                ).fetchone()

                if existing is not None:
                    # Contract requirement: return existing active request
                    result = _request_from_row(existing)
                    result["was_created"] = False
                    return result

                # 3. Create new request
                connection.execute(
                    """
                    INSERT INTO requests (
                        id, session_id, seat_label, intent_id, priority,
                        status, created_at_ms, updated_at_ms,
                        acknowledged_at_ms, completed_at_ms, acknowledged_by, notes
                    )
                    VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, NULL, NULL, NULL, ?)
                    """,
                    (
                        request_id,
                        session_id,
                        seat_label,
                        intent_id,
                        priority,
                        timestamp,
                        timestamp,
                        notes,
                    ),
                )

                event_details: dict[str, Any] = {"intent_id": intent_id}
                if client_request_id:
                    event_details["client_request_id"] = client_request_id

                connection.execute(
                    """
                    INSERT INTO request_events (
                        request_id, actor_session_id, event_type,
                        details_json, created_at_ms
                    )
                    VALUES (?, ?, 'CREATED', ?, ?)
                    """,
                    (
                        request_id,
                        session_id,
                        json.dumps(event_details),
                        timestamp,
                    ),
                )

        except sqlite3.IntegrityError as exc:
            # Handle concurrent race condition caught by idx_requests_no_active_duplicate
            if owns_transaction and ("idx_requests_no_active_duplicate" in str(exc) or (
                "UNIQUE constraint failed: requests.seat_label, requests.intent_id"
                in str(exc)
            )):
                with get_db() as conn:
                    row = conn.execute(
                        """
                        SELECT * FROM requests
                        WHERE seat_label = ? AND intent_id = ?
                          AND status IN ('PENDING', 'ACKNOWLEDGED')
                        """,
                        (seat_label, intent_id),
                    ).fetchone()
                    if row is not None:
                        result = _request_from_row(row)
                        result["was_created"] = False
                        return result
            raise

        row = connection.execute(
            "SELECT * FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()

    result = _request_from_row(row)
    result["was_created"] = True
    return result


def list_crew_requests(
    crew_session: dict[str, Any],
    *,
    include_completed: bool = False,
) -> list[dict[str, Any]]:
    """Return requests in descending order of creation."""
    _require_crew(crew_session)

    if include_completed:
        status_filter = ""
    else:
        status_filter = "WHERE status IN ('PENDING', 'ACKNOWLEDGED')"

    with get_db() as connection:
        rows = connection.execute(
            f"""
            SELECT *
            FROM requests
            {status_filter}
            ORDER BY created_at_ms DESC, id DESC
            """
        ).fetchall()

    return [_request_from_row(row) for row in rows]


def list_passenger_requests(
    passenger_session: dict[str, Any],
) -> list[dict[str, Any]]:
    """Return requests belonging only to the authenticated passenger session."""
    session_id, seat_label = _require_passenger(passenger_session)

    with get_db() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM requests
            WHERE seat_label = ?
            ORDER BY created_at_ms DESC, id DESC
            """,
            (seat_label,),
        ).fetchall()

    return [_request_from_row(row) for row in rows]


def _get_request(connection: sqlite3.Connection, request_id: str):
    row = connection.execute(
        "SELECT * FROM requests WHERE id = ?",
        (request_id,),
    ).fetchone()

    if row is None:
        raise RequestNotFoundError("Request not found")

    return row


def acknowledge_request(
    crew_session: dict[str, Any],
    request_id: str,
    response_id: str | None = None,
) -> dict[str, Any]:
    """Acknowledge a pending request and persist an optional catalog reply."""
    crew_id = _require_crew(crew_session)
    with get_db() as connection, transaction(connection, immediate=True):
        request = _get_request(connection, request_id)
        if request["status"] not in ("PENDING", "ACKNOWLEDGED"):
            raise InvalidTransitionError("Only active requests can be acknowledged")

        if response_id is not None:
            reply = load_crew_responses().get(response_id) if isinstance(response_id, str) else None
            if reply is None:
                raise InvalidCrewReplyError("Unknown crew reply")
            if reply.get("applies_to") not in (None, "all", request["intent_id"]):
                raise InvalidCrewReplyError("Crew reply does not match this request type")

        acknowledged = request["status"] == "PENDING"
        reply_updated = response_id is not None and response_id != request["crew_reply_id"]
        if acknowledged or reply_updated:
            timestamp = now_ms()
            connection.execute(
                """
                UPDATE requests
                SET status = 'ACKNOWLEDGED', updated_at_ms = ?,
                    acknowledged_at_ms = COALESCE(acknowledged_at_ms, ?),
                    acknowledged_by = COALESCE(acknowledged_by, ?),
                    crew_reply_id = COALESCE(?, crew_reply_id)
                WHERE id = ?
                """,
                (timestamp, timestamp, crew_id, response_id, request_id),
            )
            if acknowledged:
                connection.execute(
                    """
                    INSERT INTO request_events (
                        request_id, actor_session_id, event_type, details_json, created_at_ms
                    ) VALUES (?, ?, 'ACKNOWLEDGED', '{}', ?)
                    """,
                    (request_id, crew_id, timestamp),
                )
            request = _get_request(connection, request_id)

        result = _request_from_row(request)
        result["was_updated"] = acknowledged
        result["reply_updated"] = reply_updated
        return result



def cancel_request(passenger_session: dict, request_id: str) -> dict:
    session_id, seat_label = _require_passenger(passenger_session)
    with get_db() as connection, transaction(connection, immediate=True):
        item = _get_request(connection, request_id)
        if item["seat_label"] != seat_label:
            raise RequestNotFoundError("Request not found")
        if item["status"] == "CANCELLED":
            return {**_request_from_row(item), "was_updated": False}
        if item["status"] != "PENDING":
            raise InvalidTransitionError("Only pending requests can be cancelled")
        timestamp = max(now_ms(), item["updated_at_ms"])
        connection.execute(
            "UPDATE requests SET status = 'CANCELLED', updated_at_ms = ? WHERE id = ?",
            (timestamp, request_id),
        )
        connection.execute(
            """
            INSERT INTO request_events (request_id, actor_session_id, event_type, created_at_ms)
            VALUES (?, ?, 'CANCELLED', ?)
            """,
            (request_id, session_id, timestamp),
        )
        return {**_request_from_row(_get_request(connection, request_id)), "was_updated": True}


def complete_request(
    crew_session: dict[str, Any],
    request_id: str,
) -> dict[str, Any]:
    """Move an acknowledged request to completed. Repeated calls are handled idempotently."""
    crew_id = _require_crew(crew_session)
    timestamp = now_ms()

    with get_db() as connection:
        with transaction(connection, immediate=True):
            request = _get_request(connection, request_id)

            if request["status"] == "COMPLETED":
                result = _request_from_row(request)
                result["was_updated"] = False
                return result

            if request["status"] == "PENDING":
                raise InvalidTransitionError(
                    "A request must be acknowledged before completion"
                )

            if request["status"] != "ACKNOWLEDGED":
                raise InvalidTransitionError(
                    "Only acknowledged requests can be completed"
                )

            connection.execute(
                """
                UPDATE requests
                SET status = 'COMPLETED',
                    updated_at_ms = ?,
                    completed_at_ms = ?
                WHERE id = ? AND status = 'ACKNOWLEDGED'
                """,
                (timestamp, timestamp, request_id),
            )

            connection.execute(
                """
                INSERT INTO request_events (
                    request_id, actor_session_id, event_type,
                    details_json, created_at_ms
                )
                VALUES (?, ?, 'COMPLETED', '{}', ?)
                """,
                (request_id, crew_id, timestamp),
            )

        row = connection.execute(
            "SELECT * FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()

    result = _request_from_row(row)
    result["was_updated"] = True
    return result


def request_follow_up(
    passenger_session: dict[str, Any],
    request_id: str,
    message: str = "",
) -> dict[str, Any]:
    """Record a passenger follow-up for their own active request."""
    session_id, seat_label = _require_passenger(passenger_session)

    if not isinstance(message, str):
        raise ValueError("Follow-up message must be text")

    # Avoid storing unbounded client-provided text.
    message = message.strip()[:300]
    timestamp = now_ms()

    with get_db() as connection:
        with transaction(connection, immediate=True):
            request = connection.execute(
                """
                SELECT *
                FROM requests
                WHERE id = ? AND session_id = ? AND seat_label = ?
                """,
                (request_id, session_id, seat_label),
            ).fetchone()

            if request is None:
                raise RequestNotFoundError("Request not found")

            if request["status"] not in ("PENDING", "ACKNOWLEDGED"):
                raise InvalidTransitionError(
                    "Only active requests can receive a follow-up"
                )

            connection.execute(
                """
                INSERT INTO request_events (
                    request_id, actor_session_id, event_type,
                    details_json, created_at_ms
                )
                VALUES (?, ?, 'FOLLOW_UP_REQUESTED', ?, ?)
                """,
                (
                    request_id,
                    session_id,
                    json.dumps({"message": message}),
                    timestamp,
                ),
            )

        row = connection.execute(
            "SELECT * FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()

    return _request_from_row(row)


def get_request_events(request_id: str) -> list[dict[str, Any]]:
    """Return all audit events for a request in chronological order."""
    with get_db() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM request_events
            WHERE request_id = ?
            ORDER BY created_at_ms ASC, id ASC
            """,
            (request_id,),
        ).fetchall()

    events = []
    for row in rows:
        d = dict(row)
        try:
            d["details"] = json.loads(d["details_json"])
        except Exception:
            d["details"] = {}
        events.append(d)
    return events


def get_request_by_id(request_id: str) -> dict[str, Any] | None:
    """Retrieve a request by its primary key ID, or None if not found."""
    with get_db() as connection:
        row = connection.execute(
            "SELECT * FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()

    return _request_from_row(row) if row is not None else None


# Short aliases for callers that use the API contract's terminology.
get_crew_requests = list_crew_requests
get_passenger_requests = list_passenger_requests
