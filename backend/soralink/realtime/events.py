"""Authenticate connections and synchronize passenger and crew clients."""

from flask import current_app, request
from flask_socketio import emit, join_room

from soralink import database
from soralink.auth import service as auth_service
from . import socketio


@socketio.on("connect")
def socket_connect(auth_data=None):
    cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    if not token and isinstance(auth_data, dict):
        token = auth_data.get("token")
    if not token:
        token = request.args.get("token")
    if not token:
        token = request.cookies.get(cookie_name)
    if not token:
        token = request.cookies.get("soralink_session") or request.cookies.get("session_token")

    session = auth_service.get_session_by_token(token or "") if token else None
    if session is None:
        return False

    if session["role"] == "crew":
        join_room("crew:dashboard")
    elif session["role"] == "passenger":
        join_room(f"passenger:{session['id']}")
        join_room("passengers:all")
        seat = session.get("seat_label")
        if seat:
            join_room(f"passenger:seat:{seat}")

    payload = {
        "session_id": session["id"],
        "role": session["role"],
        "server_time": database.now_ms(),
    }
    if session["role"] == "passenger":
        payload["seat_label"] = session.get("seat_label")
    elif session["role"] == "crew":
        payload["crew_id"] = session.get("id")

    emit("connection_ready", payload)

    reconnect_flag = False
    if request.args.get("reconnect") in ("1", "true", "yes"):
        reconnect_flag = True
    elif isinstance(auth_data, dict) and auth_data.get("reconnect"):
        reconnect_flag = True

    if reconnect_flag:
        emit("state_resync_required", {"reason": "reconnect_or_state_mismatch"})

@socketio.on("request_resync")
def handle_request_resync(_data=None):
    cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
    token = request.cookies.get(cookie_name)
    if not token:
        token = request.cookies.get("soralink_session") or request.cookies.get("session_token")
    session = auth_service.get_session_by_token(token or "") if token else None
    if session is None:
        return False
    emit("state_resync_required", {"reason": "reconnect_or_state_mismatch"})

@socketio.on("disconnect")
def socket_disconnect():
    # The server manages room membership; clients cannot choose rooms.
    pass
