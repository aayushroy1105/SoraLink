"""Persist voice previews and track confirmation or rejection."""

import json
import os
import sqlite3
import uuid
from typing import Any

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


def get_voice_preview(preview_id: str) -> dict[str, Any] | None:
    """Retrieve a voice preview by ID."""
    with get_db() as connection:
        row = connection.execute(
            "SELECT * FROM voice_previews WHERE id = ?",
            (preview_id,),
        ).fetchone()

    return _preview_from_row(row) if row is not None else None


def consume_voice_preview(
    preview_id: str,
    request_id: str,
    current_time_ms: int | None = None,
) -> None:
    """Mark a preview as consumed by a created request."""
    timestamp = current_time_ms if current_time_ms is not None else now_ms()
    with get_db() as connection:
        with transaction(connection):
            connection.execute(
                """
                UPDATE voice_previews
                SET consumed_at_ms = ?, request_id = ?
                WHERE id = ?
                """,
                (timestamp, request_id, preview_id),
            )


def reject_voice_preview(
    preview_id: str,
    current_time_ms: int | None = None,
) -> None:
    """Mark a preview as rejected via none_of_these."""
    timestamp = current_time_ms if current_time_ms is not None else now_ms()
    with get_db() as connection:
        with transaction(connection):
            connection.execute(
                """
                UPDATE voice_previews
                SET consumed_at_ms = ?, request_id = 'REJECTED'
                WHERE id = ?
                """,
                (timestamp, preview_id),
            )


class PreviewError(Exception):
    def __init__(self, message: str, status: int, code: str):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def _owned_preview(session_id: str, preview_id: str) -> dict[str, Any]:
    preview = get_voice_preview(preview_id)
    if preview is None:
        raise PreviewError("Voice preview not found", 404, "NOT_FOUND")
    if preview["session_id"] != session_id:
        raise PreviewError("Preview does not belong to authenticated session", 403, "FORBIDDEN")
    if preview["expires_at_ms"] <= database.now_ms():
        raise PreviewError("Voice preview has expired", 410, "PREVIEW_EXPIRED")
    return preview


def confirm_preview(session: dict, preview_id: str, intent_id: str) -> tuple[dict, bool]:
    preview = _owned_preview(session["id"], preview_id)
    # Reject previously consumed previews, except for a valid idempotent retry.
    if preview["consumed_at_ms"] is not None:
        existing_req_id = preview.get("request_id")

        if existing_req_id == "REJECTED":
            raise PreviewError(
                "Preview was previously rejected",
                409,
                "PREVIEW_REJECTED",
            )

        if existing_req_id:
            existing_req = requests_service.get_request_by_id(
                existing_req_id
            )

            if existing_req is not None:
                if existing_req["intent_id"] == intent_id:
                    return existing_req, False

                raise PreviewError(
                    "Preview was already confirmed with a different intent",
                    409,
                    "PREVIEW_ALREADY_CONSUMED",
                )

        raise PreviewError(
            "Preview has already been consumed",
            409,
            "PREVIEW_ALREADY_CONSUMED",
        )

    # Validate intent ID and create request
    created = requests_service.create_request(
        session, intent_id, client_request_id=f"preview-{preview_id}"
    )
    consume_voice_preview(preview_id, created["id"])
    return created, created.get("was_created", True)


def reject_preview(session: dict, preview_id: str) -> None:
    preview = _owned_preview(session["id"], preview_id)
    if preview["consumed_at_ms"] is not None:
        raise PreviewError("Preview has already been consumed", 409, "PREVIEW_ALREADY_CONSUMED")
    reject_voice_preview(preview_id)
