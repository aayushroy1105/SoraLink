"""Publish request creation after the database commit."""

from . import socketio


def request_created(created):
    # Emit Socket.IO notifications only after durable database commit
    event_id = f"request:{created['id']}:created"
    socketio.emit(
        "request_created",
        {
            "event_id": event_id,
            "request": {
                "request_id": created["id"],
                "id": created["id"],
                "seat_label": created["seat_label"],
                "intent_id": created["intent_id"],
                "priority": created["priority"].upper(),
                "status": created["status"],
                "created_at": created["created_at_ms"],
                "notes": created["notes"],
            }
        },
        to="crew:dashboard",
    )
    target_passenger_room = (
        f"passenger:seat:{created['seat_label']}"
        if created.get("seat_label")
        else f"passenger:{created['session_id']}"
    )
    socketio.emit(
        "request_updated",
        {
            "event_id": event_id,
            "request_id": created["id"],
            "seat_label": created["seat_label"],
            "status": created["status"],
            "updated_at": created["updated_at_ms"],
        },
        to=target_passenger_room,
    )
