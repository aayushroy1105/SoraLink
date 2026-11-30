from flask import request

from soralink import database
from soralink.auth.session import authenticated
from soralink.realtime import socketio
from soralink.realtime.notifications import request_created
from soralink.services import broadcast_service, requests_service
from .responses import failure, success


def register(app):
    @app.get("/api/passenger/state")
    @authenticated("passenger")
    def passenger_state(session):
        active_broadcasts = broadcast_service.list_active_broadcasts()
        return success({
            "seat_label": session.get("seat_label"),
            "session": session,
            "requests": requests_service.list_passenger_requests(session),
            "active_broadcasts": active_broadcasts,
            "broadcasts": active_broadcasts,
            "crew_responses": requests_service.load_crew_responses(),
        })

    @app.post("/api/requests")
    @authenticated("passenger")
    def create_request(session):
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        intent_id = body.get("intent_id")
        if not intent_id or not isinstance(intent_id, str):
            return failure("intent_id is required", 400, "INVALID_INTENT")

        client_request_id = (
            body.get("client_request_id")
            or body.get("idempotency_key")
            or request.headers.get("Idempotency-Key")
        )

        try:
            created = requests_service.create_request(
                session, intent_id, client_request_id=client_request_id, notes=body.get("notes")
            )
        except requests_service.InvalidIntentError as exc:
            return failure(str(exc), 400, "INVALID_INTENT")
        except requests_service.InvalidNotesError as exc:
            return failure(str(exc), 400, "INVALID_NOTES")
        except requests_service.IdempotencyConflictError as exc:
            return failure(str(exc), 409, "IDEMPOTENCY_CONFLICT")
        except requests_service.DuplicateActiveRequestError as exc:
            return failure(str(exc), 409, "DUPLICATE_ACTIVE_REQUEST")
        except PermissionError as exc:
            return failure(str(exc), 403, "FORBIDDEN")

        was_created = created.get("was_created", True)
        if was_created:
            request_created(created)
            status_code = 201
        else:
            status_code = 200

        resp_data = {
            "request_id": created["id"],
            "id": created["id"],
            "seat_label": created["seat_label"],
            "intent_id": created["intent_id"],
            "status": created["status"],
            "priority": created["priority"].upper(),
            "created_at": created["created_at_ms"],
            "notes": created["notes"],
            "request": created,
            "confirmation_source": "manual",
        }
        return success(resp_data, status_code)

    @app.get("/api/crew/requests")
    @authenticated("crew")
    def crew_requests(session):
        include_completed = (
            request.args.get("include_completed", "").lower()
            in {"1", "true", "yes"}
        )
        items = requests_service.list_crew_requests(
            session, include_completed=include_completed
        )
        return success({"requests": items})

    @app.post("/api/crew/requests/<request_id>/acknowledge")
    @authenticated("crew")
    def acknowledge_request(session, request_id):
        body = request.get_json(silent=True) or {}
        response_id = body.get("response_id") if isinstance(body, dict) else None

        try:
            item = requests_service.acknowledge_request(session, request_id)
        except requests_service.RequestNotFoundError as exc:
            return failure(str(exc), 404, "NOT_FOUND")
        except requests_service.InvalidTransitionError as exc:
            return failure(str(exc), 409, "INVALID_TRANSITION")
        except PermissionError as exc:
            return failure(str(exc), 403, "FORBIDDEN")

        was_updated = item.get("was_updated", True)
        if was_updated:
            socketio.emit(
                "request_updated",
                {
                    "request_id": item["id"],
                    "seat_label": item["seat_label"],
                    "status": "ACKNOWLEDGED",
                    "updated_at": item["updated_at_ms"],
                },
                to="crew:dashboard",
            )
            target_passenger_room = (
                f"passenger:seat:{item['seat_label']}"
                if item.get("seat_label")
                else f"passenger:{item['session_id']}"
            )
            socketio.emit(
                "request_updated",
                {
                    "request_id": item["id"],
                    "seat_label": item["seat_label"],
                    "status": "ACKNOWLEDGED",
                    "updated_at": item["updated_at_ms"],
                },
                to=target_passenger_room,
            )
            if response_id:
                crew_responses = requests_service.load_crew_responses()
                response_data = crew_responses.get(response_id)
                if response_data:
                    socketio.emit(
                        "crew_reply",
                        {
                            "request_id": item["id"],
                            "response_id": response_id,
                            "labels": response_data.get("messages", {}),
                            "created_at": item["updated_at_ms"],
                        },
                        to=target_passenger_room,
                    )

        return success({"request": item})

    @app.post("/api/crew/requests/<request_id>/complete")
    @authenticated("crew")
    def complete_request(session, request_id):
        try:
            item = requests_service.complete_request(session, request_id)
        except requests_service.RequestNotFoundError as exc:
            return failure(str(exc), 404, "NOT_FOUND")
        except requests_service.InvalidTransitionError as exc:
            return failure(str(exc), 409, "INVALID_TRANSITION")
        except PermissionError as exc:
            return failure(str(exc), 403, "FORBIDDEN")

        was_updated = item.get("was_updated", True)
        if was_updated:
            socketio.emit(
                "request_updated",
                {
                    "request_id": item["id"],
                    "seat_label": item["seat_label"],
                    "status": "COMPLETED",
                    "updated_at": item["updated_at_ms"],
                },
                to="crew:dashboard",
            )
            target_passenger_room = (
                f"passenger:seat:{item['seat_label']}"
                if item.get("seat_label")
                else f"passenger:{item['session_id']}"
            )
            socketio.emit(
                "request_updated",
                {
                    "request_id": item["id"],
                    "seat_label": item["seat_label"],
                    "status": "COMPLETED",
                    "updated_at": item["updated_at_ms"],
                },
                to=target_passenger_room,
            )

        return success({"request": item})

    @app.post("/api/crew/requests/<request_id>/follow_up")
    @authenticated("passenger")
    def follow_up(session, request_id):
        body = request.get_json(silent=True) or {}
        try:
            item = requests_service.request_follow_up(
                session, request_id, body.get("message", "")
            )
        except requests_service.RequestNotFoundError as exc:
            return failure(str(exc), 404, "NOT_FOUND")
        except requests_service.InvalidTransitionError as exc:
            return failure(str(exc), 409, "INVALID_TRANSITION")
        except (ValueError, PermissionError) as exc:
            return failure(str(exc), 400, "INVALID_FOLLOW_UP")

        socketio.emit("follow_up_requested", {
            "request_id": request_id,
            "session_id": session["id"],
        }, to="crew:dashboard")
        return success({"request": item})

    @app.get("/api/passenger/replies")
    @authenticated("passenger")
    def passenger_replies(session):
        requests = requests_service.list_passenger_requests(session)
        crew_responses = requests_service.load_crew_responses()
        return success({
            "requests": requests,
            "crew_responses": crew_responses,
        })
