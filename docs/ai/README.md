# Voice inference

The backend accepts an allowlisted audio upload. The speech adapter validates the upload, acquires a bounded inference slot, decodes into mono 16 kHz samples, and invokes local Whisper. It checks duration and silence and removes the temporary file. The pipeline passes the transcript to the intent classifier and returns a typed preview, including the outcome, candidates, and attributes.

The default speech implementation is `ai/speech/whisper.py`. The default classification implementation is `ai/classification/setfit.py`. `ai/interfaces.py` defines speech and classifier call contracts, structured results, and readiness. To change a local model, supply an adapter that satisfies the protocol and select it in `ai/pipelines/voice.py`. Keep canonical intent labels and the HTTP result shape stable.

The Flask route formats the preview. `services/voice_previews.py` persists it, verifies ownership and expiry, and advances confirmation or rejection. A confirmed request uses the same request service as other intents. Model code has no database or Flask dependency.

Server-side dependencies and weights are optional. The current installation has neither model weights nor the optional inference dependencies. The browser fallback can use Web Speech where supported and classifies the transcript in JavaScript. Users can also edit the transcript manually.

Read [model restoration](../../models/README.md), [intent catalog](INTENT_CATALOG.md), and the [historical benchmark](BENCHMARK_2026-10-23.md).
