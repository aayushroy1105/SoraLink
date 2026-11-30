"""Run speech recognition and classification without application state."""

import time
from typing import Any

from soralink.catalog import load_intent_contract

from ..classification import setfit
from ..interfaces import IntentClassifier, ModelReadiness, SpeechRecognizer, VoicePipelineResult
from ..speech import whisper


def get_ai_readiness() -> ModelReadiness:
    return {
        "voice_model": whisper.get_voice_readiness(),
        "classifier": setfit.get_classifier_readiness(),
    }


def init_ai_models(force: bool = False) -> ModelReadiness:
    load_intent_contract(refresh=force)
    whisper.init_voice_model(force=force)
    setfit.init_classifier(force=force)
    return get_ai_readiness()


_LAST_PREVIEW_META: dict[str, Any] = {}


def process_edited_transcript(transcript: str) -> VoicePipelineResult:
    with whisper.inference_slot():
        result = setfit.classify_text(transcript)
        return {**result, "transcript": transcript, "language": None}


def process_voice_preview(
    audio_bytes: bytes,
    mime_type: str,
    *,
    recognize: SpeechRecognizer = whisper.recognize,
    classify: IntentClassifier = setfit.classify_text,
) -> VoicePipelineResult:
    extension = whisper.validate_upload(audio_bytes, mime_type)
    with whisper.inference_slot():
        started = time.perf_counter()
        speech = recognize(audio_bytes, extension)
        result = classify(speech.transcript)
        _LAST_PREVIEW_META.update(
            duration_seconds=round(speech.duration_seconds, 2),
            processing_ms=round((time.perf_counter() - started) * 1000, 1),
            device=speech.device,
        )
        return {
            "transcript": speech.transcript,
            "language": speech.language,
            "suggested_intent": result["suggested_intent"],
            "attributes": result["attributes"],
            "candidates": result["candidates"],
            "outcome": result["outcome"],
            "requires_choice": result["requires_choice"],
        }
