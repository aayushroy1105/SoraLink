"""Authenticate connections and synchronize passenger and crew clients."""

from threading import RLock, Timer

from flask import current_app, request
from flask import session as socket_session
from flask_socketio import disconnect, emit, join_room

from soralink import database
from soralink.auth import service as auth_service
from . import socketio

session_lock = RLock()
_connections = {}


def _expire_connection(server, sid):
    with session_lock:
        if (server, sid) in _connections:
            server.disconnect(sid, namespace="/")


def publish(event, payload, *, to=None):
    """Deliver only to authenticated sockets whose session is still active."""
    server = socketio.server
    with session_lock:
        participants = list(server.manager.get_participants("/", to))
        for sid, _ in participants:
            connection = _connections.get((server, sid))
            if connection is None:
                continue
            expires_at, _ = connection
            if expires_at <= auth_service._now_ms():
                server.disconnect(sid, namespace="/")
            else:
                server.emit(event, payload, to=sid, namespace="/")


def disconnect_session(session_id):
    room = f"session:{session_id}"
    participants = list(socketio.server.manager.get_participants("/", room))
    for sid, _ in participants:
        socketio.server.disconnect(sid, namespace="/")


@socketio.on("connect")
def socket_connect(auth_data=None):
    with session_lock:
        return _connect(auth_data)


def _connect(auth_data):
    cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    if not token and isinstance(auth_data, dict):
        token = auth_data.get("token")
    if not token:
        token = request.cookies.get(cookie_name)
    if not token:
        token = request.cookies.get("soralink_session") or request.cookies.get("session_token")

    session = auth_service.get_session_by_token(token or "") if token else None
    if session is None:
        return False

    socket_session["token"] = token
    join_room(f"session:{session['id']}")

    if session["role"] == "crew":
        join_room("crew:dashboard")
    elif session["role"] == "passenger":
        join_room(f"passenger:{session['id']}")
        join_room("passengers:all")
        seat = session.get("seat_label")
        if seat:
            join_room(f"passenger:seat:{seat}")

    remaining = session["expires_at_ms"] - auth_service._now_ms()
    if remaining <= 0:
        return False
    server = socketio.server
    timer = Timer(remaining / 1000, _expire_connection, (server, request.sid))
    timer.daemon = True
    _connections[server, request.sid] = (session["expires_at_ms"], timer)
    timer.start()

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
    with session_lock:
        if auth_service.get_session_by_token(socket_session.get("token")) is None:
            disconnect()
            return
        emit("state_resync_required", {"reason": "reconnect_or_state_mismatch"})


@socketio.on("disconnect")
def socket_disconnect(_reason=None):
    with session_lock:
        connection = _connections.pop((socketio.server, request.sid), None)
        if connection is not None:
            connection[1].cancel()
