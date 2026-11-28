from flask import render_template

from .responses import failure, success


def register(app):
    @app.get("/api/health")
    def health():
        return success({"service": "SoraLink", "status": "ok"})

    @app.get("/")
    @app.get("/login")
    def page_login():
        return render_template("login.html")

    @app.get("/passenger")
    def page_passenger():
        return render_template("passenger.html")

    @app.get("/crew")
    def page_crew():
        return render_template("crew.html")

    @app.errorhandler(404)
    def not_found(_error):
        return failure("Endpoint not found", 404, "NOT_FOUND")

    @app.errorhandler(413)
    def upload_too_large(_error):
        return failure("Request payload is too large", 413, "PAYLOAD_TOO_LARGE")

    @app.errorhandler(500)
    def internal_error(_error):
        app.logger.exception("Unhandled SoraLink application error")
        return failure("Internal server error", 500, "INTERNAL_ERROR")
