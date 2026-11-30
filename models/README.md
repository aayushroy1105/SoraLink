# Local model restoration

SoraLink can run without these files. Restore trusted exported model directories before trying local voice inference. The local server preloads the exports from disk when they are installed.

- `whisper/` needs a complete faster-whisper CTranslate2 export, including `model.bin`, `config.json`, `tokenizer.json`, and vocabulary/preprocessor files supplied with the export.
- `setfit/` needs the full trained SetFit export, including the sentence-transformer encoder, tokenizer and configuration files, weights, and the trained `model_head.pkl`. Restore the exported `intent_labels.json` manifest when available. The model head must match the 15 canonical intent IDs in `data/catalog/intents.json`. Use only a trusted SetFit export because its model head is a pickle.

Override the directories with `SORALINK_WHISPER_DIR` and `SORALINK_CLASSIFIER_DIR`. The previous classifier folder name was `setfit_intent_classifier`. Point the environment variable to it or copy its complete verified contents to `setfit/`.

The restored exports occupy 973,976,199 bytes (929 MiB). `manifest.json` lists the original sizes and SHA-256 hashes. The SetFit export includes its encoder.

On Apple Silicon, use native Python 3.13 for the verified inference stack. Keep the model-free Python 3.14 environment in `backend/.venv`. Install the inference packages in a fresh application environment from the project root:

```sh
python3.13 -m venv backend/.venv-ai
backend/.venv-ai/bin/python -m pip install -r backend/requirements/ai-inference.txt
backend/.venv-ai/bin/python -m pip check
```

The combined launcher `python3.14 scripts/dev/run.py` uses the AI environment when installed. To start Flask directly, run `backend/.venv-ai/bin/python backend/run.py`.

From the project root, use the backend virtual environment to run the readiness probe:

```sh
cd backend
.venv-ai/bin/python -c 'from soralink.ai.pipelines.voice import init_ai_models; print(init_ai_models())'
```

Set model path overrides in the shell when using the probe directly. Expect `UNAVAILABLE` for missing or failed exports. The scripts in `scripts/models/` can download a compatible Whisper export or training encoder, train the classifier, and evaluate the pipeline when the optional environment is ready. Use `--help` to see each script’s parameters.
