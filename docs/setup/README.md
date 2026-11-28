# Developer setup

Follow the [root README](../../README.md) for install and launch commands. The Vite project lives in `frontend/` and uses `package-lock.json`. The Flask entry point is `backend/run.py` and the Python virtual environment lives in `backend/.venv/`.

Start from the defaults in [.env.example](../../.env.example). `backend/run.py` and the demo seed command load the root `.env`. Vite reads the root `.env` for its host, port, and proxy target. Use OS environment variables for per-command overrides. Keep the browser on the Vite origin for both the REST and WebSocket paths.

Run the backend tests with `backend/.venv/bin/python -m pytest backend/tests -q`. The tests use pytest temporary databases and deterministic AI fakes. For an interactive smoke test, take a disposable copy of the database before starting Flask:

```sh
backend/.venv/bin/python - <<'PY'
from contextlib import closing
import sqlite3

with closing(sqlite3.connect("file:data/database/soralink.db?mode=ro", uri=True)) as source:
    with closing(sqlite3.connect("data/database/smoke.db")) as smoke:
        source.backup(smoke)
        assert smoke.execute("PRAGMA integrity_check").fetchone() == ("ok",)
PY
SORALINK_DB_PATH=data/database/smoke.db backend/.venv/bin/python backend/run.py
```

Use the same copy only for a single smoke-test run. Seed demo invitations explicitly if testing a fresh database. Check [the local network guide](NETWORK_SETUP.md) before testing from a phone or another computer.
