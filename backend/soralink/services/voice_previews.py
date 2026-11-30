"""Persist voice previews and track confirmation or rejection."""

from contextlib import contextmanager
import json
import sqlite3
import uuid
from typing import Any, Callable

from soralink import database
from . import requests_service

from soralink.database import get_db, now_ms, transaction

DEFAULT_PREVIEW_TTL_SECONDS = 30 * 60


def _preview_from_row(row: sqlite3.Row | dict[str, Any]) -> dict[str, Any]:
    data = dict(row)
    raw_alts = data.get("alternatives_json", "[]")
    try:
        alternatives = json.loads(raw_alts) if isinstance(raw_alts, str) else raw_alts
    except (json.JSONDecodeError, TypeError):
        alternatives = []

    return {
        "id": data.get("id"),
        "preview_id": data.get("id"),
        "session_id": data.get("session_id"),
        "transcript": data.get("transcript"),
        "intent_id": data.get("intent_id"),
        "confidence": data.get("confidence"),
        "alternatives": alternatives,
        "created_at_ms": data.get("created_at_ms"),
        "expires_at_ms": data.get("expires_at_ms"),
        "consumed_at_ms": data.get("consumed_at_ms"),
        "request_id": data.get("request_id"),
    }


def create_voice_preview(
    session_id: str,
    transcript: str,
    intent_id: str | None,
    confidence: float | None,
    alternatives: list[dict[str, Any]],
    ttl_seconds: int = DEFAULT_PREVIEW_TTL_SECONDS,
    current_time_ms: int | None = None,
) -> dict[str, Any]:
    """Persist an expiring voice preview bound to an authenticated session."""
    timestamp = current_time_ms if current_time_ms is not None else now_ms()
    with get_db() as connection, transaction(connection):
        return _insert_preview(connection, session_id, transcript, intent_id, confidence,
                               alternatives, timestamp, ttl_seconds)


def _insert_preview(connection, session_id, transcript, intent_id, confidence, alternatives, timestamp, ttl_seconds):
    return _preview_from_row(connection.execute(
        """
        INSERT INTO voice_previews (
            id, session_id, transcript, intent_id, confidence,
            alternatives_json, created_at_ms, expires_at_ms
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (str(uuid.uuid4()), session_id, transcript, intent_id, confidence,
         json.dumps(alternatives), timestamp, timestamp + ttl_seconds * 1000),
    ).fetchone())


def get_voice_preview(preview_id: str) -> dict[str, Any] | None:
    """Retrieve a voice preview by ID."""
    with get_db() as connection:
        row = connection.execute(
            "SELECT * FROM voice_previews WHERE id = ?",
            (preview_id,),
        ).fetchone()

    return _preview_from_row(row) if row is not None else None


class PreviewError(Exception):
    def __init__(self, message: str, status: int, code: str):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


@contextmanager
def _write_preview():
    # Reserve the writer before reading. A deferred read cannot safely upgrade
    # if another connection has committed since this connection's snapshot.
    try:
        with get_db() as connection, transaction(connection, immediate=True):
            yield connection
    except sqlite3.OperationalError as exc:
        if (getattr(exc, "sqlite_errorcode", 0) & 0xff) not in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED):
            raise
        raise PreviewError("The request is busy. Retry this voice confirmation.", 503, "PREVIEW_BUSY") from exc


def _owned_preview(connection, session_id, preview_id):
    row = connection.execute("SELECT * FROM voice_previews WHERE id = ?", (preview_id,)).fetchone()
    if row is None:
        raise PreviewError("Voice preview not found.", 404, "PREVIEW_NOT_FOUND")
    if row["session_id"] != session_id:
        raise PreviewError("Voice preview is unavailable for this session.", 403, "PREVIEW_NOT_OWNED")
    return _preview_from_row(row)


def _check_lifecycle(preview, *, allowed_state=None, timestamp=None):
    timestamp = database.now_ms() if timestamp is None else timestamp
    if preview["expires_at_ms"] <= timestamp:
        raise PreviewError("Voice preview expired. Record again or choose a manual request.", 410, "PREVIEW_EXPIRED")
    if preview["request_id"] == "REJECTED" and allowed_state != "REJECTED":
        raise PreviewError("Voice preview was rejected. Record again or choose a manual request.", 409, "PREVIEW_REJECTED")
    if preview["request_id"] == "INVALIDATED" and allowed_state != "INVALIDATED":
        raise PreviewError("Transcript changed. Review the edited transcript before sending.", 409, "PREVIEW_INVALIDATED")


def _check_choice(preview, intent_id, transcript):
    if transcript is not None and transcript != preview["transcript"]:
        raise PreviewError("Transcript changed. Review the edited transcript before sending.", 409, "PREVIEW_INVALIDATED")
    requests_service.validate_intent(intent_id)
    alternatives = preview["alternatives"]
    allowed = {
        candidate.get("intent_id") for candidate in alternatives[:3] if isinstance(candidate, dict)
    } if isinstance(alternatives, list) else set()
    allowed.add(preview["intent_id"])
    if intent_id not in allowed:
        raise PreviewError("Choose an intent offered by this voice preview.", 422, "INTENT_NOT_IN_PREVIEW")


def select_preview(session, preview_id, intent_id, transcript, action):
    with _write_preview() as connection:
        preview = _owned_preview(connection, session["id"], preview_id)
        _check_lifecycle(preview)
        if preview["consumed_at_ms"] is not None:
            raise PreviewError("Voice preview already confirmed.", 409, "PREVIEW_CONSUMED")
        _check_choice(preview, intent_id, transcript)
        if (not isinstance(transcript, str) or action not in ("choose", "accept_suggestion")
                or (action == "accept_suggestion" and intent_id != preview["intent_id"])):
            raise PreviewError("Deliberately select an offered intent.", 422, "SELECTION_REQUIRED")
        selection = str(uuid.uuid4())
        connection.execute(
            "INSERT INTO voice_preview_selections (id, preview_id, intent_id) VALUES (?, ?, ?)",
            (selection, preview_id, intent_id),
        )
        return selection


def confirm_preview(session, preview_id, intent_id, transcript, selection):
    with _write_preview() as connection:
        preview = _owned_preview(connection, session["id"], preview_id)
        _check_lifecycle(preview)
        _check_choice(preview, intent_id, transcript)
        if not isinstance(transcript, str) or not isinstance(selection, str) or not connection.execute(
            "SELECT 1 FROM voice_preview_selections WHERE id = ? AND preview_id = ? AND intent_id = ?",
            (selection, preview_id, intent_id),
        ).fetchone():
            raise PreviewError("Deliberately select an offered intent before sending.", 422, "SELECTION_REQUIRED")

        receipt = connection.execute(
            "SELECT * FROM voice_confirmation_receipts WHERE preview_id = ?", (preview_id,)
        ).fetchone()
        if receipt is not None and receipt["intent_id"] == intent_id:
            return json.loads(receipt["request_snapshot_json"]), False
        if preview["consumed_at_ms"] is not None or receipt is not None:
            raise PreviewError("Voice preview already confirmed with another choice.", 409, "PREVIEW_CONSUMED")

        # Keep the exact transcript on the preview. Use the same request-note limit
        # as the separate manual path.
        notes = preview["transcript"].replace("\x00", "")[:requests_service.MAX_NOTE_LENGTH]
        created = requests_service.create_request_in_transaction(connection, session, intent_id, notes=notes)
        was_created = created.pop("was_created")
        connection.execute(
            "INSERT INTO voice_confirmation_receipts VALUES (?, ?, ?, ?)",
            (preview_id, intent_id, created["id"], json.dumps(created)),
        )
        connection.execute(
            "UPDATE voice_previews SET consumed_at_ms = ?, request_id = ? WHERE id = ?",
            (database.now_ms(), created["id"], preview_id),
        )
        return created, was_created


def close_preview(session, preview_id, reason):
    assert reason in ("INVALIDATED", "REJECTED")
    with _write_preview() as connection:
        _close_preview(connection, session["id"], preview_id, reason, database.now_ms())


def _close_preview(connection, session_id, preview_id, reason, timestamp):
    preview = _owned_preview(connection, session_id, preview_id)
    _check_lifecycle(preview, allowed_state=reason, timestamp=timestamp)
    if preview["request_id"] == reason:
        return
    if preview["consumed_at_ms"] is not None:
        raise PreviewError("Voice preview already confirmed.", 409, "PREVIEW_CONSUMED")
    connection.execute(
        "UPDATE voice_previews SET consumed_at_ms = ?, request_id = ? WHERE id = ?",
        (timestamp, reason, preview_id),
    )


def _existing_reclassification(connection, session_id, preview_id, transcript, timestamp):
    _close_preview(connection, session_id, preview_id, "INVALIDATED", timestamp)
    row = connection.execute(
        "SELECT response_json FROM voice_preview_revisions WHERE source_preview_id = ?", (preview_id,),
    ).fetchone()
    if row is None:
        return None
    response = json.loads(row["response_json"])
    if response["transcript"] != transcript:
        raise PreviewError(
            "This edit already has a new preview. Record again or choose a manual request.",
            409, "PREVIEW_ALREADY_RECLASSIFIED",
        )
    return response


def reclassify_preview(
    session_id: str, preview_id: str, transcript: str, describe: Callable[[], dict], ttl_seconds: int,
) -> dict:
    with _write_preview() as connection:
        existing = _existing_reclassification(connection, session_id, preview_id, transcript, database.now_ms())
        if existing is not None:
            return existing

    # Classify outside the SQLite writer lock, then recheck expiry and retries.
    response = describe()
    with _write_preview() as connection:
        timestamp = database.now_ms()
        existing = _existing_reclassification(connection, session_id, preview_id, transcript, timestamp)
        if existing is not None:
            return existing
        child = _insert_preview(
            connection, session_id, transcript, response["intent_id"], response["confidence"],
            response["alternatives"], timestamp, ttl_seconds,
        )
        response = {**response, "preview_id": child["id"]}
        connection.execute(
            "INSERT INTO voice_preview_revisions VALUES (?, ?, ?)",
            (preview_id, child["id"], json.dumps(response)),
        )
        return response
