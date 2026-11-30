# Voice inference

The backend accepts an allowlisted audio upload. The speech adapter validates the upload, acquires a bounded inference slot, decodes into mono 16 kHz samples, and invokes local Whisper. It checks duration and silence and removes the temporary file. The pipeline passes the transcript to the intent classifier and returns a typed preview, including the outcome, candidates, and attributes.

The default speech implementation is `ai/speech/whisper.py`. The default classification implementation is `ai/classification/setfit.py`. `ai/interfaces.py` defines speech and classifier call contracts, structured results, and readiness. To change a local model, supply an adapter that satisfies the protocol and select it in `ai/pipelines/voice.py`. Keep canonical intent labels and the HTTP result shape stable.

The Flask route formats the preview. `services/voice_previews.py` persists it, verifies ownership and expiry, and advances confirmation or rejection. A confirmed request uses the same request service as other intents. Model code has no database or Flask dependency.

The local server preloads the installed models and reuses them. Model files stay in the application and load offline. The recovered classifier uses suggestion confidence 0.60, margin 0.05, and unreliable confidence 0.35.

The browser records audio and displays the server preview. Passengers deliberately choose an offered intent before confirming. Editing keeps the original preview closed and requests a fresh server classification of the edited text. Transcript text remains separate from the classifier's normalization and from interface translation.

Users can switch to manual requests when inference is unavailable or unreliable. The interface keeps its existing languages and falls back to English for unsupported locales, including Hinglish and Punjabi. Audio classification can still process these languages.

Read [model restoration](../../models/README.md), [intent catalog](INTENT_CATALOG.md), and the [historical benchmark](BENCHMARK_2026-10-23.md).
