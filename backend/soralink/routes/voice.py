from flask import request

from soralink.catalog import load_intent_catalog
from soralink.ai.interfaces import VoiceProcessingError
from soralink.ai.pipelines import voice as pipeline
from soralink.auth.session import authenticated
from soralink.realtime.notifications import request_created
from soralink.services import requests_service, voice_previews
from .responses import failure, success


def register(app):
    @app.post("/api/voice_request")
    @authenticated("passenger")
    def voice_request(session):
        if "audio" not in request.files:
            return failure("audio file is required", 400, "BAD_REQUEST")

        audio_file = request.files["audio"]
        filename = (audio_file.filename or "").lower()
        content_type = audio_file.content_type or ""

        # Infer a supported MIME type only when the browser omits it.
        if not content_type or content_type == "application/octet-stream":
            extensions = {
                ".webm": "audio/webm",
                ".mp4": "audio/mp4",
                ".m4a": "audio/mp4",
                ".wav": "audio/wav",
                ".mp3": "audio/mpeg",
                ".ogg": "audio/ogg",
            }
            content_type = next(
                (mime for ext, mime in extensions.items() if filename.endswith(ext)),
                content_type or "application/octet-stream",
            )

        audio_bytes = audio_file.read()

        try:
            data = describe_preview(pipeline.process_voice_preview(audio_bytes, content_type))
        except VoiceProcessingError as exc:
            return failure(exc.message, exc.http_status, exc.code)
        except Exception:
            app.logger.exception("Voice preview processing failed unexpectedly")
            return failure("Audio processing failed", 500, "INTERNAL_ERROR")

        preview = voice_previews.create_voice_preview(
            session["id"], data["transcript"], data["intent_id"], data["confidence"],
            data["alternatives"], ttl_seconds=app.config["VOICE_PREVIEW_TTL_SECONDS"],
        )
        return success({"preview_id": preview["id"], **data})

    def describe_preview(result):
        transcript = result.get("transcript", "")
        if not transcript.strip():
            raise VoiceProcessingError(
                "SILENCE_OR_NO_SPEECH",
                "No clear speech was recognized. Please try again or tap a request card.",
                422,
            )

        outcome = result.get("outcome", "UNRELIABLE")
        suggested = result.get("suggested_intent")
        candidates = result.get("candidates") or []
        attributes = result.get("attributes") or {}
        requires_choice = bool(result.get("requires_choice", True))

        catalog = {
            item["id"]: item
            for item in load_intent_catalog()
        }

        alternatives = []
        for candidate in candidates:
            intent_id = candidate.get("intent_id")
            if intent_id not in catalog or any(item["intent_id"] == intent_id for item in alternatives):
                continue
            item = catalog[intent_id]
            alternatives.append({
                "intent_id": intent_id,
                "label": item.get("label", intent_id),
                "priority": item.get("priority", "routine"),
                "confidence": float(candidate.get("score", 0.0)),
            })

        # A suggestion is displayed separately from the passenger's selection.
        intent_id = None
        confidence = alternatives[0]["confidence"] if alternatives else 0.0
        if outcome == "SUGGESTED":
            proposed_id = (suggested or {}).get("intent_id")
            if proposed_id in catalog:
                intent_id = proposed_id
                confidence = float(suggested.get("score", confidence))
            else:
                outcome = "UNRELIABLE"
                requires_choice = True

        alternatives = alternatives[:3] if outcome != "UNRELIABLE" else []
        return {
            "transcript": transcript,
            "language": result.get("language"),
            "intent_id": intent_id,
            "confidence": confidence,
            "needs_confirmation": True,
            "alternatives": alternatives,
            "outcome": outcome,
            "attributes": attributes,
            "candidates": [
                {"intent_id": item["intent_id"], "score": item["confidence"]} for item in alternatives
            ],
            "requires_choice": requires_choice,
            "allow_none_of_these": intent_id is None,
        }

    @app.post("/api/voice_request/confirm")
    @authenticated("passenger")
    def confirm_voice_request(session):
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        preview_id = body.get("preview_id")
        intent_id = body.get("intent_id")

        if not preview_id or not isinstance(preview_id, str):
            return failure("preview_id is required", 400, "BAD_REQUEST")
        if not intent_id or not isinstance(intent_id, str):
            return failure("intent_id is required", 400, "BAD_REQUEST")

        try:
            created, was_created = voice_previews.confirm_preview(
                session, preview_id, intent_id, body.get("transcript"), body.get("selection_id")
            )
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)
        except requests_service.InvalidIntentError as exc:
            return failure(str(exc), 400, "INVALID_INTENT")
        except requests_service.IdempotencyConflictError as exc:
            return failure(str(exc), 409, "IDEMPOTENCY_CONFLICT")
        except PermissionError as exc:
            return failure(str(exc), 403, "FORBIDDEN")

        if was_created:
            try:
                request_created(created)
            except Exception:
                app.logger.exception("Voice confirmation committed but realtime delivery failed")
            status_code = 201
        else:
            status_code = 200

        resp_data = {
            "request_id": created["id"],
            "id": created["id"],
            "seat_label": created["seat_label"],
            "intent_id": created["intent_id"],
            "status": created["status"],
            "priority": created["priority"].upper(),
            "created_at": created["created_at_ms"],
            "request": created,
            "confirmation_source": "voice",
        }
        return success(resp_data, status_code)

    @app.post("/api/voice_request/none_of_these")
    @authenticated("passenger")
    def reject_voice_request(session):
        if not request.is_json:
            return failure("Request body must be JSON", 400, "BAD_REQUEST")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return failure("Request body must be a JSON object", 400, "BAD_REQUEST")

        preview_id = body.get("preview_id")
        if not preview_id or not isinstance(preview_id, str):
            return failure("preview_id is required", 400, "BAD_REQUEST")

        try:
            voice_previews.close_preview(session, preview_id, "REJECTED")
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)

        return success({
            "preview_id": preview_id,
            "needs_visual_fallback": True,
            "intents": load_intent_catalog(),
        })

    @app.post("/api/voice_request/select")
    @authenticated("passenger")
    def select_voice_request(session):
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or not all(
            isinstance(body.get(key), str) and body[key] for key in ("preview_id", "intent_id")
        ):
            return failure("Preview ID and intent ID are required.", 400, "BAD_REQUEST")
        try:
            selection = voice_previews.select_preview(
                session, body["preview_id"], body["intent_id"], body.get("transcript"), body.get("action")
            )
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)
        except requests_service.InvalidIntentError as exc:
            return failure(str(exc), 400, "INVALID_INTENT")
        return success({"selection_id": selection})

    @app.post("/api/voice_request/invalidate")
    @authenticated("passenger")
    def invalidate_voice_request(session):
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or not isinstance(body.get("preview_id"), str) or not body["preview_id"]:
            return failure("Preview ID is required.", 400, "BAD_REQUEST")
        try:
            voice_previews.close_preview(session, body["preview_id"], "INVALIDATED")
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)
        return success({"invalidated": True})

    @app.post("/api/voice_request/reclassify")
    @authenticated("passenger")
    def reclassify_voice_request(session):
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or not isinstance(body.get("preview_id"), str) or not body["preview_id"]:
            return failure("Preview ID is required.", 400, "BAD_REQUEST")
        transcript = body.get("transcript")
        if (
            not isinstance(transcript, str) or not transcript.strip() or len(transcript) > 2000
            or "\x00" in transcript or any("\ud800" <= char <= "\udfff" for char in transcript)
        ):
            return failure("Provide a valid transcript of 1 to 2000 characters.", 400, "BAD_REQUEST")
        try:
            data = voice_previews.reclassify_preview(
                session["id"], body["preview_id"], transcript,
                lambda: describe_preview(pipeline.process_edited_transcript(transcript)),
                app.config["VOICE_PREVIEW_TTL_SECONDS"],
            )
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)
        except VoiceProcessingError as exc:
            return failure(exc.message, exc.http_status, exc.code)
        return success(data)
