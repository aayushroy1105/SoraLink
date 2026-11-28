from flask import request

from soralink.auth import service as auth_service
from soralink.auth.session import _apply_session_cookie, _clear_session_cookie, authenticated
from .responses import failure, success


def register(app):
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

        try:
            result = auth_service.authenticate_passenger(seat_label, demo_code)
            resp, status = success({
                "role": "passenger",
                "seat_label": result["session"]["seat_label"],
                "session_id": result["session"]["id"],
            }, 200)
            return _apply_session_cookie(resp, result["token"]), status
        except auth_service.AuthenticationError as exc:
            return failure(str(exc), 401, "INVALID_CREDENTIALS")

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

        try:
            result = auth_service.authenticate_crew(username, password)
            resp, status = success({
                "role": "crew",
                "crew_id": result["session"]["id"],
                "session_id": result["session"]["id"],
            }, 200)
            return _apply_session_cookie(resp, result["token"]), status
        except auth_service.AuthenticationError as exc:
            return failure(str(exc), 401, "INVALID_CREDENTIALS")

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
