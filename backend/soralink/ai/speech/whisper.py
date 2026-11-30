"""Validate audio and transcribe with a local Whisper export."""

from __future__ import annotations

from contextlib import contextmanager
import os
import tempfile
import threading
import uuid
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import numpy as np

from soralink.config.paths import MODELS_DIR, configured_path
from ..interfaces import ModelStatus, SpeechResult, VoiceProcessingError

DEFAULT_WHISPER_DIR = MODELS_DIR / "whisper"

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MiB
MAX_AUDIO_SECONDS = 20.0
TARGET_AUDIO_SECONDS = 15.0
SAMPLE_RATE = 16_000

#: Allowlisted MIME types -> safe file extension. The client filename is ignored.
MIME_EXTENSION_MAP: dict[str, str] = {
    "audio/webm;codecs=opus": ".webm",
    "audio/webm": ".webm",
    "audio/mp4": ".mp4",
    "audio/mp4;codecs=mp4a.40.2": ".m4a",
    "audio/mp4;codecs=mp4a": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/m4a": ".m4a",
    "audio/mp4a-latm": ".m4a",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/ogg;codecs=opus": ".ogg",
    "audio/ogg": ".ogg",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
}


def _env_int(name: str, default: int, minimum: int = 1) -> int:
    try:
        return max(minimum, int(os.environ.get(name, default)))
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        value = float(os.environ.get(name, default))
        return value if value > 0 else default
    except (TypeError, ValueError):
        return default


MAX_CONCURRENT_INFERENCES = _env_int("SORALINK_MAX_CONCURRENT_INFERENCES", 1)
SEMAPHORE_TIMEOUT_SECONDS = _env_float("SORALINK_SEMAPHORE_TIMEOUT", 2.0)

#: One GPU, so one inference at a time by default.
_INFERENCE_SEMAPHORE = threading.BoundedSemaphore(MAX_CONCURRENT_INFERENCES)


# --------------------------------------------------------------------------- #
# Validation                                                                   #
# --------------------------------------------------------------------------- #
def canonical_mime_type(mime_type: str | None) -> str:
    """Lowercase, drop spaces and extra parameters after the first codec group."""
    if not mime_type:
        return ""
    raw = str(mime_type).split(",")[0].strip().lower().replace(" ", "")
    return raw


def resolve_audio_extension(mime_type: str | None) -> str:
    """Return the safe extension for an allowlisted MIME type or raise."""
    key = canonical_mime_type(mime_type)
    # Exact matching only: an approved container with an unapproved codec
    # (e.g. "audio/webm;codecs=vp9") is rejected rather than silently accepted.
    extension = MIME_EXTENSION_MAP.get(key)
    if extension is None:
        raise VoiceProcessingError(
            "UNSUPPORTED_AUDIO_TYPE",
            "That audio format is not supported. Please record again in this browser.",
            400,
        )
    return extension


def validate_upload(audio_bytes: bytes | bytearray | None, mime_type: str | None) -> str:
    """Validate size/type and return the safe extension. Never trusts filenames."""
    if audio_bytes is None:
        raise VoiceProcessingError(
            "AUDIO_MISSING",
            "No recording was received. Please record your request or tap a request card.",
            400,
        )
    if not isinstance(audio_bytes, (bytes, bytearray)):
        raise VoiceProcessingError(
            "AUDIO_MISSING",
            "No recording was received. Please record your request or tap a request card.",
            400,
        )
    if len(audio_bytes) == 0:
        raise VoiceProcessingError(
            "AUDIO_MISSING",
            "The recording was empty. Please try again or tap a request card.",
            400,
        )
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise VoiceProcessingError(
            "AUDIO_TOO_LARGE",
            "That recording is too large. Please record a shorter request.",
            413,
        )
    return resolve_audio_extension(mime_type)


# --------------------------------------------------------------------------- #
# Whisper singleton                                                            #
# --------------------------------------------------------------------------- #
class _VoiceState:
    model: Any = None
    device: str | None = None
    compute_type: str | None = None
    requested_compute_type: str | None = None
    load_error: str | None = None


_VOICE = _VoiceState()
_VOICE_LOCK = threading.Lock()


def _whisper_dir() -> Path:
    return configured_path("SORALINK_WHISPER_DIR", DEFAULT_WHISPER_DIR)


def _cuda_available() -> bool:
    try:
        import torch

        return bool(torch.cuda.is_available())
    except Exception:
        return False


def init_voice_model(force: bool = False) -> bool:
    """Load faster-whisper from ``./models/whisper`` once (CUDA, CPU fallback)."""
    with _VOICE_LOCK:
        if _VOICE.model is not None and not force:
            return True
        _VOICE.model = None
        _VOICE.device = None
        _VOICE.compute_type = None
        _VOICE.requested_compute_type = None
        _VOICE.load_error = None

        model_dir = _whisper_dir()
        if not all((model_dir / filename).is_file() for filename in ("model.bin", "tokenizer.json", "config.json")):
            _VOICE.load_error = "whisper export is incomplete"
            return False

        try:
            from faster_whisper import WhisperModel
        except Exception as exc:  # pragma: no cover - dependency missing
            _VOICE.load_error = f"{type(exc).__name__}"
            return False

        attempts: list[tuple[str, str]] = []
        if _cuda_available():
            attempts.append(("cuda", "int8_float16"))
        attempts.append(("cpu", "int8"))

        last_error = "unknown"
        for device, compute_type in attempts:
            try:
                model = WhisperModel(
                    str(model_dir),
                    device=device,
                    compute_type=compute_type,
                    local_files_only=True,
                )
            except Exception as exc:  # CUDA/cuDNN mismatch, corrupted weights, ...
                last_error = f"{type(exc).__name__}: {exc}"
                continue
            _VOICE.model = model
            _VOICE.device = model.model.device
            _VOICE.compute_type = model.model.compute_type
            _VOICE.requested_compute_type = compute_type
            return True

        _VOICE.load_error = last_error
        return False


def get_voice_readiness() -> ModelStatus:
    return "READY" if _VOICE.model is not None else "UNAVAILABLE"


def _temp_audio_dir() -> Path:
    directory = Path(tempfile.gettempdir()) / "soralink_audio"
    directory.mkdir(parents=True, exist_ok=True)
    try:  # best effort on Windows; POSIX gets 0700
        os.chmod(directory, 0o700)
    except OSError:  # pragma: no cover - platform dependent
        pass
    return directory


def _acquire_inference_slot() -> bool:
    return _INFERENCE_SEMAPHORE.acquire(timeout=SEMAPHORE_TIMEOUT_SECONDS)


def _release_inference_slot() -> None:
    try:
        _INFERENCE_SEMAPHORE.release()
    except ValueError:  # pragma: no cover - defensive
        pass


# --------------------------------------------------------------------------- #
# Transcription                                                               #
# --------------------------------------------------------------------------- #
def _decode_samples(path: Path) -> np.ndarray:
    import numpy as np

    try:
        from faster_whisper.audio import decode_audio  # type: ignore[attr-defined]
    except Exception:  # pragma: no cover - older layouts
        from faster_whisper import decode_audio  # type: ignore[no-redef]

    try:
        samples = decode_audio(str(path), sampling_rate=SAMPLE_RATE)
    except Exception as exc:
        raise VoiceProcessingError(
            "UNSUPPORTED_AUDIO_TYPE",
            "The recording could not be read. Please record again or tap a request card.",
            400,
        ) from exc

    samples = np.asarray(samples, dtype=np.float32).reshape(-1)
    if samples.size == 0:
        raise VoiceProcessingError(
            "SILENCE_OR_NO_SPEECH",
            "No clear speech was detected. Please try again or tap a request card.",
            422,
        )
    return samples


def _transcribe(model: Any, samples: np.ndarray) -> tuple[str, str, float]:
    import numpy as np

    duration = float(samples.size) / float(SAMPLE_RATE)
    if duration > MAX_AUDIO_SECONDS:
        raise VoiceProcessingError(
            "AUDIO_TOO_LONG",
            f"Recording is {duration:.1f}s; the maximum is {MAX_AUDIO_SECONDS:.0f} seconds.",
            422,
        )
    peak = float(np.max(np.abs(samples))) if samples.size else 0.0
    if duration < 0.25 or peak < 1e-3:
        raise VoiceProcessingError(
            "SILENCE_OR_NO_SPEECH",
            "No clear speech was detected. Please try again or tap a request card.",
            422,
        )

    segments, info = model.transcribe(
        samples,
        vad_filter=True,
        beam_size=1,
        condition_on_previous_text=False,
    )
    parts = [segment.text.strip() for segment in segments if getattr(segment, "text", "").strip()]
    transcript = " ".join(parts).strip()

    info_duration = float(getattr(info, "duration", 0.0) or 0.0)
    if info_duration > MAX_AUDIO_SECONDS:
        raise VoiceProcessingError(
            "AUDIO_TOO_LONG",
            f"Recording is {info_duration:.1f}s; the maximum is {MAX_AUDIO_SECONDS:.0f} seconds.",
            422,
        )

    language = str(getattr(info, "language", "") or "en").split("-")[0].lower()
    if not transcript:
        raise VoiceProcessingError(
            "SILENCE_OR_NO_SPEECH",
            "No clear speech was detected. Please try again or tap a request card.",
            422,
        )
    return transcript, language, max(duration, info_duration)


# --------------------------------------------------------------------------- #
# Public entrypoint                                                            #


@contextmanager
def inference_slot():
    if not _acquire_inference_slot():
        raise VoiceProcessingError(
            "MODEL_BUSY",
            "Voice recognition is currently busy. Please retry or use a request card.",
            503,
        )
    try:
        yield
    finally:
        _release_inference_slot()


def recognize(audio_bytes: bytes, extension: str) -> SpeechResult:
    if not init_voice_model():
        raise VoiceProcessingError(
            "MODEL_UNAVAILABLE",
            "Voice recognition is not available right now. Please tap a request card.",
            503,
        )

    temp_path = _temp_audio_dir() / f"soralink_audio_{uuid.uuid4().hex}{extension}"
    try:
        with temp_path.open("wb") as handle:
            handle.write(audio_bytes)
        samples = _decode_samples(temp_path)
        try:
            transcript, language, duration = _transcribe(_VOICE.model, samples)
        except VoiceProcessingError:
            raise
        except Exception as exc:
            raise VoiceProcessingError(
                "TRANSCRIPTION_FAILED",
                "Voice recognition failed. Try again or choose a request card.",
                503,
            ) from exc
        return SpeechResult(transcript, language, duration, _VOICE.device)
    finally:
        try:
            temp_path.unlink(missing_ok=True)
        except OSError:  # Windows file lock
            pass
