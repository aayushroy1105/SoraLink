from flask import current_app, request

from soralink.catalog import load_intent_catalog
from soralink.ai.interfaces import VoiceProcessingError
from soralink.ai.pipelines import voice as pipeline
from soralink.ai.speech import whisper
from soralink.auth.session import authenticated
from soralink.realtime.notifications import request_created
from soralink.services import requests_service, voice_previews
from .responses import failure, success


def register(app):
    @app.post("/api/crew/pa/transcribe")
    @authenticated("crew")
    def transcribe_announcement(_session):
        audio = request.files.get("audio")
        if audio is None:
            return failure("No announcement recording was received.", 400, "AUDIO_MISSING")

        try:
            content = audio.read(whisper.MAX_AUDIO_BYTES + 1)
            extension = whisper.validate_upload(content, audio.content_type)
            with whisper.inference_slot():
                speech = whisper.recognize(content, extension)
        except VoiceProcessingError as exc:
            message = {
                "AUDIO_MISSING": "No announcement audio was recorded. Try again or type the announcement.",
                "SILENCE_OR_NO_SPEECH": "No clear speech was recognized. Try again or type the announcement.",
                "MODEL_BUSY": "Local transcription is busy. Try again in a moment.",
                "MODEL_UNAVAILABLE": "Local transcription is unavailable. You can type the announcement.",
            }.get(exc.code, exc.message)
            return failure(message, exc.http_status, exc.code)
        except Exception:
            app.logger.exception("Crew announcement transcription failed")
            return failure("The recording could not be transcribed. Try again or type the announcement.", 500, "INTERNAL_ERROR")

        transcript = speech.transcript.strip()
        if not transcript:
            return failure("No clear speech was recognized. Try again or type the announcement.", 422, "SILENCE_OR_NO_SPEECH")
        return success({"transcript": transcript})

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

        audio_bytes = audio_file.read(whisper.MAX_AUDIO_BYTES + 1)

        try:
            result = pipeline.process_voice_preview(audio_bytes, content_type)
        except VoiceProcessingError as exc:
            return failure(exc.message, exc.http_status, exc.code)
        except Exception:
            app.logger.exception("Voice preview processing failed unexpectedly")
            return failure("Audio processing failed", 500, "INTERNAL_ERROR")

        transcript = result.get("transcript", "").strip()
        if not transcript:
            return failure(
                "No clear speech was recognized. Please try again or tap a request card.",
                422,
                "SILENCE_OR_NO_SPEECH",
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
            if not intent_id:
                continue
            item = catalog.get(intent_id, {})
            alternatives.append({
                "intent_id": intent_id,
                "label": item.get("label", intent_id),
                "priority": item.get("priority", "routine"),
                "confidence": float(candidate.get("score", 0.0)),
            })

        # Only an explicit SUGGESTED outcome may preselect an intent.
        intent_id = None
        confidence = alternatives[0]["confidence"] if alternatives else 0.0
        if outcome == "SUGGESTED" and suggested:
            proposed_id = suggested.get("intent_id")
            if proposed_id in catalog:
                intent_id = proposed_id
                confidence = float(suggested.get("score", confidence))
            else:
                outcome = "UNRELIABLE"
                requires_choice = True

        preview = voice_previews.create_voice_preview(
            session_id=session["id"],
            transcript=transcript,
            intent_id=intent_id,
            confidence=confidence,
            alternatives=alternatives,
            ttl_seconds=current_app.config["VOICE_PREVIEW_TTL_SECONDS"],
        )

        return success({
            "preview_id": preview["id"],
            "transcript": transcript,
            "language": result.get("language"),
            "intent_id": intent_id,
            "confidence": confidence,
            "needs_confirmation": True,
            "alternatives": alternatives[:3],
            "outcome": outcome,
            "attributes": attributes,
            "candidates": candidates,
            "requires_choice": requires_choice,
            "allow_none_of_these": intent_id is None,
        })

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

        transcript = body.get("transcript")
        if transcript is not None and not isinstance(transcript, str):
            return failure("transcript must be a string", 400, "INVALID_NOTES")

        try:
            created, was_created = voice_previews.confirm_preview(session, preview_id, intent_id, transcript)
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)
        except requests_service.InvalidNotesError as exc:
            return failure(str(exc), 400, "INVALID_NOTES")
        except requests_service.InvalidIntentError as exc:
            return failure(str(exc), 400, "INVALID_INTENT")
        except requests_service.IdempotencyConflictError as exc:
            return failure(str(exc), 409, "IDEMPOTENCY_CONFLICT")
        except PermissionError as exc:
            return failure(str(exc), 403, "FORBIDDEN")

        if was_created:
            request_created(created)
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
            voice_previews.reject_preview(session, preview_id)
        except voice_previews.PreviewError as exc:
            return failure(exc.message, exc.status, exc.code)

        return success({
            "preview_id": preview_id,
            "needs_visual_fallback": True,
            "intents": load_intent_catalog(),
        })
