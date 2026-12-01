# Install and verify local models

Use the [Python 3.13.18 AI environment](../README.md#install). Provision weights before disconnecting the host from the internet. Keep the full exports private and outside Git.

| Directory | Required export |
| --- | --- |
| `models/whisper/` | Faster-Whisper Small CTranslate2 export with `model.bin`, `config.json`, `tokenizer.json`, and the accompanying vocabulary and preprocessing files. |
| `models/setfit/` | The trained SoraLink SetFit export with sentence encoder, tokenizer, configuration, weights, and `model_head.pkl`. Preserve the `intent_labels.json` manifest if supplied with the export. |

Restore the directories from a trusted copy. A fresh checkout includes the catalog and training code. Access to the original trained export is required to reproduce the same predictions. The SetFit head loads a pickle, so use only a trusted artifact. The head must expose the 15 IDs in [the canonical catalog](../data/catalog/intents.json).

For a fresh Whisper installation, obtain the `Systran/faster-whisper-small` CTranslate2 snapshot while connected. Download only into a fresh model directory. Training a new SetFit export is a separate workflow documented by `scripts/models/train_classifier.py --help`; the generic encoder alone cannot classify SoraLink intents. Use `SORALINK_WHISPER_DIR` and `SORALINK_CLASSIFIER_DIR` to select another complete export without copying it.

## Offline verification

Run from the project root. The probe reads model path overrides from the shell and returns readiness for both adapters.

```bash
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONPATH=backend \
  backend/.venv-ai/bin/python - <<'PY'
from soralink.ai.pipelines.voice import init_ai_models
from soralink.ai.classification.setfit import classify_text

status = init_ai_models()
print(status)
assert all(value == "READY" for value in status.values()), status
medical = classify_text("My baby cannot breathe")
assert medical["outcome"] == "REQUIRES_CHOICE"
assert medical["candidates"][0]["intent_id"] == "medical_help"
print(classify_text("Could I have some warm water, please?"))
PY
```

An `UNAVAILABLE` result indicates missing files or a load failure. Check the full directory contents, `pip check`, and the hardware's available runtime. Use the [browser checklist](../docs/offline-cabin-test.md) to verify actual recorded audio and the crew announcement path.

The verified MacBook inference environment uses PyTorch 2.10.0, Faster-Whisper 1.2.1, CTranslate2 4.8.3, PyAV 18.1.1, SetFit 1.2.0, sentence-transformers 6.2.0, Transformers 5.20.2, scikit-learn 1.9.1, and NumPy 2.5.4. The exported classifier depends on a compatible scikit-learn runtime. Restore the verified versions if a newer install fails to load the head.
