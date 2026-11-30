"""Model boundaries and results shared by adapters and the pipeline."""

from dataclasses import dataclass
from typing import Any, Literal, Protocol, TypedDict

ModelStatus = Literal["READY", "UNAVAILABLE"]


class ModelReadiness(TypedDict):
    voice_model: ModelStatus
    classifier: ModelStatus


@dataclass(frozen=True)
class SpeechResult:
    transcript: str
    language: str
    duration_seconds: float
    device: str | None


class IntentCandidate(TypedDict):
    intent_id: str
    score: float


class ClassificationResult(TypedDict):
    transcript: str
    suggested_intent: IntentCandidate | None
    attributes: dict[str, Any]
    candidates: list[IntentCandidate]
    outcome: Literal["SUGGESTED", "REQUIRES_CHOICE", "UNRELIABLE"]
    requires_choice: bool


class VoicePipelineResult(ClassificationResult):
    language: str | None


class SpeechRecognizer(Protocol):
    def __call__(self, audio_bytes: bytes, extension: str) -> SpeechResult: ...


class IntentClassifier(Protocol):
    def __call__(self, transcript: str) -> ClassificationResult: ...


class VoiceProcessingError(Exception):
    """Passenger-safe, machine-readable failure for the AI/voice layer.

    ``code`` is one of the frozen Part 9.4 values; ``http_status`` is what the
    backend should return. Messages never contain paths or tracebacks.
    """

    def __init__(self, code: str, message: str, http_status: int) -> None:
        super().__init__(message)
        self.code = str(code)
        self.message = str(message)
        self.http_status = int(http_status)

    def to_dict(self) -> dict[str, Any]:
        return {"error": {"code": self.code, "message": self.message}}

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"VoiceProcessingError(code={self.code!r}, http_status={self.http_status})"
