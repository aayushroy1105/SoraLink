# Local AI inference

The passenger and crew browsers record using MediaRecorder and upload the clip to Flask. The shared speech adapter validates the MIME type and size, decodes mono 16 kHz audio, checks duration and silence, and calls Faster-Whisper Small. The adapter deletes its temporary audio file on success or failure. Model initialization is protected by locks. A bounded inference slot limits concurrent passenger and crew recordings.

Passenger audio also passes through SetFit. The classifier maps probability columns using the exported model head's class order and validates all 15 frozen IDs at load time. Vocabulary coverage, urgent cues, and model confidence affect whether a transcript receives a suggestion, requires a choice, or needs manual fallback. Strong medical cues surface a medical choice ahead of a conflicting baby-care prediction. The scores remain model outputs.

The server persists each voice preview to SQLite with its passenger session and expiry. The passenger can edit the transcript and choose the request type. Confirmation validates the preview and creates or deduplicates the request atomically. Crew transcription uses the same speech adapter and fills the announcement draft for review.

The API returns an error if a local model is unavailable. Service cards, typed requests, and typed or preset crew announcements remain available. Recording performance and accuracy vary with audio, accents, and hardware. The [model guide](../../models/README.md) covers installation and offline verification. See the [intent catalog](INTENT_CATALOG.md) and [historical benchmark](BENCHMARK_2026-10-23.md).
