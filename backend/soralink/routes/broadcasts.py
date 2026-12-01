from flask import request

from soralink.auth.session import authenticated
from soralink.realtime import socketio
from soralink.services import broadcast_service
from .responses import failure, success


def register(app):
    @app.get("/api/passenger/broadcasts")
    @app.get("/api/pa/active")
    @authenticated("passenger")
    def passenger_broadcasts(session):
        items = broadcast_service.list_active_broadcasts()
        return success({
            "broadcasts": items,
            "active_broadcasts": items,
        })

    @app.get("/api/crew/pa/broadcasts")
    @app.get("/api/crew/broadcasts")
    @authenticated("crew")
    def crew_broadcasts(session):
        include_inactive = (
            request.args.get("include_inactive", "").lower()
            in {"1", "true", "yes"}
        )
        items = broadcast_service.list_crew_broadcasts(
            session, include_inactive=include_inactive
        )
        return success({"broadcasts": items})

    @app.post("/api/crew/pa/broadcast")
    @app.post("/api/crew/broadcasts")
    @authenticated("crew")
    def create_broadcast(session):
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        # Reject client-supplied announcement text and spoofed metadata
        if any(k in body for k in ("text", "body", "title", "custom_text")):
            return failure(
                "Client-supplied announcement text is not permitted; reference an approved pa_card_id",
                400,
                "INVALID_BROADCAST",
            )

        if any(k in body for k in ("created_by", "created_at", "created_at_ms", "expires_at", "expires_at_ms", "ended_at", "ended_at_ms", "active_status", "role")):
            return failure(
                "Client-supplied metadata is not permitted",
                400,
                "INVALID_METADATA",
            )

        pa_card_id = body.get("pa_card_id") or body.get("card_id")
        if not pa_card_id or not isinstance(pa_card_id, str):
            return failure("pa_card_id is required", 400, "INVALID_CARD")

        duration_seconds = body.get("duration_seconds")
        if duration_seconds is None:
            duration_seconds = body.get("ttl_seconds")
        if duration_seconds is not None:
            if isinstance(duration_seconds, bool) or not isinstance(duration_seconds, int):
                return failure("duration_seconds must be an integer", 400, "BAD_REQUEST")

        try:
            item = broadcast_service.create_broadcast(
                session,
                pa_card_id=pa_card_id,
                duration_seconds=duration_seconds,
            )
        except broadcast_service.InvalidBroadcastError as exc:
            return failure(str(exc), 400, "INVALID_BROADCAST")
        except broadcast_service.BroadcastAuthorizationError as exc:
            return failure(str(exc), 403, "FORBIDDEN")
        except Exception as exc:
            app.logger.exception("Failed to persist broadcast")
            return failure("Failed to persist broadcast", 500, "INTERNAL_ERROR")

        # Emit Socket.IO notification only after successful database commit
        socketio.emit("pa_broadcast_created", item)

        resp_data = {
            "broadcast_id": item["id"],
            "id": item["id"],
            "pa_card_id": item["pa_card_id"],
            "title": item["title"],
            "body": item["body"],
            "category": item["category"],
            "active_status": True,
            "created_at": item["created_at_ms"],
            "created_at_ms": item["created_at_ms"],
            "expires_at": item["expires_at_ms"],
            "expires_at_ms": item["expires_at_ms"],
            "broadcast": item,
        }
        return success(resp_data, 201)

    @app.post("/api/crew/pa/voice_broadcast")
    @app.post("/api/crew/voice_broadcast")
    @app.post("/api/crew/pa/voice")
    @authenticated("crew")
    def create_voice_broadcast(session):
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")
        try:
            item = broadcast_service.create_custom_broadcast(session, body)
        except broadcast_service.InvalidBroadcastError as exc:
            return failure(str(exc), 400, "INVALID_BROADCAST")
        except broadcast_service.BroadcastAuthorizationError as exc:
            return failure(str(exc), 403, "FORBIDDEN")
        broadcast_id = item["id"]
        socketio.emit("pa_broadcast_created", item)

        return success({
            "broadcast_id": broadcast_id,
            "id": broadcast_id,
            "pa_card_id": "custom_announcement",
            "title": item["title"],
            "body": item["body"],
            "category": item["category"],
            "active_status": True,
            "created_at_ms": item["created_at_ms"],
            "expires_at_ms": item["expires_at_ms"],
            "broadcast": item,
        }, 201)

    @app.post("/api/crew/pa/end")
    @app.patch("/api/crew/pa/broadcast/<broadcast_id>")
    @authenticated("crew")
    def end_broadcast(session, broadcast_id=None):
        if broadcast_id is None:
            body = request.get_json(silent=True) or {}
            if isinstance(body, dict):
                broadcast_id = body.get("broadcast_id") or body.get("id")

        if not broadcast_id or not isinstance(broadcast_id, str):
            return failure("broadcast_id is required", 400, "BAD_REQUEST")

        try:
            item = broadcast_service.end_broadcast(session, broadcast_id)
        except broadcast_service.BroadcastNotFoundError as exc:
            return failure(str(exc), 404, "NOT_FOUND")
        except broadcast_service.BroadcastAuthorizationError as exc:
            return failure(str(exc), 403, "FORBIDDEN")
        except broadcast_service.BroadcastServiceError as exc:
            return failure(str(exc), 400, "INVALID_BROADCAST")
        except Exception as exc:
            app.logger.exception("Failed to end broadcast")
            return failure("Failed to end broadcast", 500, "INTERNAL_ERROR")

        event_data = {
            "broadcast_id": item["id"],
            "id": item["id"],
            "ended_at": item["ended_at_ms"],
            "ended_at_ms": item["ended_at_ms"],
        }
        socketio.emit("pa_broadcast_ended", event_data)

        return success({"broadcast": item, "broadcast_id": item["id"], "ended_at": item["ended_at_ms"]})
