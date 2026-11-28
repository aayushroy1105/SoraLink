from flask import jsonify


def success(data=None, status=200):
    return jsonify({"ok": True, "data": data or {}}), status


def failure(message, status=400, code="BAD_REQUEST"):
    return jsonify({
        "ok": False,
        "error": {"code": code, "message": message},
    }), status
