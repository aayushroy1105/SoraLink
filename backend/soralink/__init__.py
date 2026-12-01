"""SoraLink Flask application factory."""

import os

from flask import Flask


def create_app(config_name=None):
    from .config import get_config
    from .database import init_db
    from .realtime import events, socketio
    from .routes import auth, broadcasts, content, requests, system, voice

    app = Flask(__name__)
    app.config.from_object(get_config(config_name))
    origin = os.environ.get("SORALINK_CORS_ORIGINS", "").strip()
    if origin == "*" or "," in origin:
        raise ValueError("SORALINK_CORS_ORIGINS must be a single browser origin.")
    socketio.init_app(
        app,
        async_mode=app.config["SOCKETIO_ASYNC_MODE"],
        cors_allowed_origins=origin or None,
    )

    with app.app_context():
        init_db()

    for routes in (system, auth, requests, voice, content, broadcasts):
        routes.register(app)
    return app
