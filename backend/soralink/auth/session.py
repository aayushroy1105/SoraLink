"""Read and validate sessions for Flask endpoints."""

from functools import wraps

from flask import current_app, request

from . import service as auth_service
from ..routes.responses import failure


def _apply_session_cookie(response, token):
    cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
    ttl = current_app.config.get("SESSION_TTL_SECONDS", 8 * 3600)
    secure = current_app.config.get("SESSION_COOKIE_SECURE", False) or request.is_secure
    response.set_cookie(
        key=cookie_name,
        value=token,
        max_age=ttl,
        httponly=True,
        samesite="Lax",
        secure=secure,
        path="/",
    )
    response.headers["X-Session-Token"] = token
    response.headers["Access-Control-Expose-Headers"] = "X-Session-Token"
    return response

def _clear_session_cookie(response):
    cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
    secure = current_app.config.get("SESSION_COOKIE_SECURE", False) or request.is_secure
    response.delete_cookie(
        key=cookie_name,
        path="/",
        httponly=True,
        samesite="Lax",
        secure=secure,
    )
    return response

def current_session():
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    if not token:
        token = request.headers.get("X-Session-Token")
    if not token:
        cookie_name = current_app.config.get("SESSION_COOKIE_NAME", "soralink_session")
        token = request.cookies.get(cookie_name)
    if not token:
        token = request.cookies.get("soralink_session") or request.cookies.get("session_token")
    if not token:
        raise auth_service.AuthenticationError("Missing session cookie")

    session = auth_service.get_session_by_token(token)
    if session is None:
        raise auth_service.AuthenticationError("Missing, invalid, expired, or revoked session")
    return session

def authenticated(role=None):
    """Protect a route using the server-resolved session."""
    def decorator(function):
        @wraps(function)
        def wrapper(*args, **kwargs):
            try:
                session = current_session()
                if role:
                    auth_service.require_role(session, role)
                return function(session, *args, **kwargs)
            except auth_service.AuthenticationError as exc:
                return failure(str(exc), 401, "UNAUTHENTICATED")
            except auth_service.AuthorizationError as exc:
                return failure(str(exc), 403, "FORBIDDEN")
        return wrapper
    return decorator
