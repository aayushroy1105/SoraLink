"""Persist voice previews and track confirmation or rejection."""

import json
import sqlite3
import uuid
from typing import Any

from soralink import database
from . import requests_service

from soralink.database import get_db, now_ms, transaction

DEFAULT_PREVIEW_TTL_SECONDS = 30 * 60
MAX_TRANSCRIPT_LENGTH = 2000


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
    preview_id = str(uuid.uuid4())
    timestamp = current_time_ms if current_time_ms is not None else now_ms()
    expires_at = timestamp + ttl_seconds * 1000
    alternatives_json = json.dumps(alternatives)

    with get_db() as connection:
        with transaction(connection):
            connection.execute(
                """
                INSERT INTO voice_previews (
                    id, session_id, transcript, intent_id, confidence,
                    alternatives_json, created_at_ms, expires_at_ms,
                    consumed_at_ms, request_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)
                """,
                (
                    preview_id,
                    session_id,
                    transcript,
                    intent_id,
                    confidence,
                    alternatives_json,
                    timestamp,
                    expires_at,
                ),
            )

        row = connection.execute(
            "SELECT * FROM voice_previews WHERE id = ?",
            (preview_id,),
        ).fetchone()

    return _preview_from_row(row)


class PreviewError(Exception):
    def __init__(self, message: str, status: int, code: str):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def _owned_preview(connection: sqlite3.Connection, session_id: str, preview_id: str) -> dict:
    row = connection.execute(
        "SELECT * FROM voice_previews WHERE id = ?", (preview_id,)
    ).fetchone()
    if row is None:
        raise PreviewError("Voice preview not found", 404, "NOT_FOUND")
    preview = dict(row)
    if preview["session_id"] != session_id:
        raise PreviewError("Preview does not belong to authenticated session", 403, "FORBIDDEN")
    if preview["expires_at_ms"] <= database.now_ms():
        raise PreviewError("Voice preview has expired", 410, "PREVIEW_EXPIRED")
    return preview


def confirm_preview(
    session: dict, preview_id: str, intent_id: str, transcript: str | None = None
) -> tuple[dict, bool]:
    with get_db() as connection, transaction(connection, immediate=True):
        preview = _owned_preview(connection, session["id"], preview_id)
        if preview["consumed_at_ms"] is not None:
            existing_req_id = preview["request_id"]
            if existing_req_id == "REJECTED":
                raise PreviewError("Preview was previously rejected", 409, "PREVIEW_REJECTED")
            if existing_req_id:
                existing_req = requests_service.get_request_by_id(existing_req_id)
                if existing_req is not None and existing_req["intent_id"] == intent_id:
                    return existing_req, False
            raise PreviewError(
                "Preview has already been consumed", 409, "PREVIEW_ALREADY_CONSUMED"
            )

        notes = transcript.strip() if transcript is not None else preview["transcript"]
        if not notes:
            raise PreviewError("Transcript cannot be blank", 400, "INVALID_NOTES")
        created = requests_service.create_request(
            session, intent_id, client_request_id=f"preview-{preview_id}",
            notes=notes, connection=connection, max_note_length=MAX_TRANSCRIPT_LENGTH,
        )
        connection.execute(
            "UPDATE voice_previews SET transcript = ?, consumed_at_ms = ?, request_id = ? WHERE id = ?",
            (notes, now_ms(), created["id"], preview_id),
        )
        return created, created["was_created"]


def reject_preview(session: dict, preview_id: str) -> None:
    with get_db() as connection, transaction(connection, immediate=True):
        preview = _owned_preview(connection, session["id"], preview_id)
        if preview["consumed_at_ms"] is not None:
            raise PreviewError("Preview has already been consumed", 409, "PREVIEW_ALREADY_CONSUMED")
        connection.execute(
            "UPDATE voice_previews SET consumed_at_ms = ?, request_id = 'REJECTED' WHERE id = ?",
            (now_ms(), preview_id),
        )
