from ipaddress import IPv6Address, ip_address, ip_network
from math import ceil
from threading import Lock
from time import monotonic

from flask import request

from soralink.auth import service as auth_service
from soralink.auth.session import _apply_session_cookie, _clear_session_cookie, authenticated
from .responses import failure, success


def register(app):
    attempts = {}
    attempts_lock = Lock()

    def authenticate(role, verify, *credentials):
        peer = ip_address(request.remote_addr or "127.0.0.1")
        if isinstance(peer, IPv6Address) and peer.ipv4_mapped:
            peer = peer.ipv4_mapped
        if peer.is_loopback:
            # The local Vite proxy replaces this header with the TCP peer address.
            try:
                peer = ip_address(request.headers.get("X-SoraLink-Client-IP", str(peer)))
            except ValueError:
                pass
        if isinstance(peer, IPv6Address):
            peer = peer.ipv4_mapped or ip_network((peer, 64), strict=False)
        key = (role, peer)

        with attempts_lock:
            now = monotonic()
            for identity, (_, until) in list(attempts.items()):
                if until <= now:
                    del attempts[identity]
            count, until = attempts.get(key, (0, now + 60))
            if count >= 5:
                response, status = failure("Too many login attempts. Try again shortly.", 429, "LOGIN_THROTTLED")
                response.headers["Retry-After"] = str(ceil(until - now))
                return response, status
            try:
                result = verify(*credentials)
            except auth_service.AuthenticationError as exc:
                count += 1
                attempts[key] = (count, now + 60 if count == 5 else until)
                return failure(str(exc), 401, "INVALID_CREDENTIALS")
            attempts.pop(key, None)

        session = result["session"]
        data = {"role": role, "session_id": session["id"]}
        if role == "crew":
            data["crew_id"] = session["id"]
        else:
            data["seat_label"] = session["seat_label"]
        response, status = success(data, 200)
        return _apply_session_cookie(response, result["token"]), status

    @app.post("/api/auth/passenger")
    def passenger_login():
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        seat_label = body.get("seat_label")
        demo_code = body.get("demo_code") or body.get("invite_code")

        if not seat_label or not demo_code or not isinstance(seat_label, str) or not isinstance(demo_code, str):
            return failure("seat_label and demo_code are required strings", 400, "BAD_REQUEST")

        return authenticate("passenger", auth_service.authenticate_passenger, seat_label, demo_code)

    @app.post("/api/auth/crew")
    def crew_login():
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        username = body.get("username")
        password = body.get("password") or body.get("crew_code") or body.get("crew_pin")

        if not password or (username is None and not body.get("crew_code") and not body.get("crew_pin")):
            return failure("username and password are required", 400, "BAD_REQUEST")

        if not username:
            username = "crew_demo"

        if not isinstance(username, str) or not isinstance(password, str):
            return failure("username and password must be strings", 400, "BAD_REQUEST")

        return authenticate("crew", auth_service.authenticate_crew, username, password)

    @app.get("/api/auth/me")
    @authenticated()
    def who_am_i(session):
        data = {
            "role": session["role"],
            "session_id": session["id"],
            "session": {
                "id": session["id"],
                "role": session["role"],
                "seat_label": session.get("seat_label"),
                "created_at_ms": session.get("created_at_ms"),
                "expires_at_ms": session.get("expires_at_ms"),
            },
        }
        if session["role"] == "passenger":
            data["seat_label"] = session.get("seat_label")
        elif session["role"] == "crew":
            data["crew_id"] = session["id"]

        return success(data)

    @app.post("/api/auth/logout")
    @authenticated()
    def logout(session):
        auth_service.revoke_session(session["id"])
        resp, status = success({"logged_out": True}, 200)
        return _clear_session_cookie(resp), status
