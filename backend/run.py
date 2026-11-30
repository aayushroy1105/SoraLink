"""Run the local Flask and Socket.IO server."""

from pathlib import Path

from dotenv import load_dotenv
from werkzeug.serving import is_running_from_reloader

from soralink import create_app


if __name__ == "__main__":
    load_dotenv(Path(__file__).resolve().parents[1] / ".env", interpolate=False)

    from soralink.realtime import socketio

    app = create_app()
    if not app.config["DEBUG"] or is_running_from_reloader():
        from soralink.ai.pipelines.voice import init_ai_models

        init_ai_models()
    socketio.run(
        app,
        host=app.config["HOST"],
        port=app.config["PORT"],
        debug=app.config["DEBUG"],
        allow_unsafe_werkzeug=app.config["ENV"] == "development",
    )
