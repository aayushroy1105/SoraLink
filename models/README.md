# Local model restoration

SoraLink can run without these files. Restore trusted exported model directories before trying local voice inference. The server loads models lazily and uses local files only.

- `whisper/` needs a complete faster-whisper CTranslate2 export, including `model.bin`, `config.json`, `tokenizer.json`, and vocabulary/preprocessor files supplied with the export.
- `setfit/` needs the full trained SetFit export, including the sentence-transformer encoder, tokenizer and configuration files, weights, and the trained `model_head.pkl`. Restore the exported `intent_labels.json` manifest when available. The model head must match the 15 canonical intent IDs in `data/catalog/intents.json`. Use only a trusted SetFit export because its model head is a pickle.

Override the directories with `SORALINK_WHISPER_DIR` and `SORALINK_CLASSIFIER_DIR`. The previous classifier folder name was `setfit_intent_classifier`. Point the environment variable to it or copy its complete verified contents to `setfit/`.

Choose a Python and platform combination that provides wheels for the optional AI dependencies. Install `backend/requirements/ai-inference.txt` in an isolated environment for inference. Install `ai-training.txt` only for training or evaluation. Current model-free operation was verified with Python 3.14.10. The optional stack and real inference have their own compatibility and hardware requirements.

From the project root, use the backend virtual environment to run the readiness probe:

```sh
cd backend
.venv/bin/python -c 'from soralink.ai.pipelines.voice import init_ai_models; print(init_ai_models())'
```

Set model path overrides in the shell when using the probe directly. Expect `UNAVAILABLE` for missing or failed exports. The scripts in `scripts/models/` can download a compatible Whisper export or training encoder, train the classifier, and evaluate the pipeline when the optional environment is ready. Use `--help` to see each script’s parameters.
