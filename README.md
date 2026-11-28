# SoraLink

SoraLink connects airline passengers and cabin crew over a local network. Passengers can use service cards, typed requests, or voice. Crew can acknowledge and complete requests, reply, and broadcast cabin announcements.

## Architecture

- `frontend/` contains the React and TypeScript passenger and crew screens, REST client, and Socket.IO client.
- `backend/soralink/` is a Flask modular monolith with HTTP routes, authentication, application services, SQLite, and Socket.IO.
- `data/catalog/` contains the canonical intents, crew replies, and announcement cards. Runtime SQLite lives in `data/database/`.
- `models/` is the local restore location for optional Whisper and SetFit exports.
- `scripts/` contains launch, demo data maintenance, and model tools.

See [system architecture](docs/architecture/README.md), [API and events](docs/api/README.md), [AI architecture](docs/ai/README.md), and [developer setup](docs/setup/README.md).

## Setup

Use Node.js 22.12 or newer with npm and Python 3.14. The backend was verified with Python 3.14.10. Run from the project root on macOS or Linux.

```sh
npm --prefix frontend ci
python3.14 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements/base.txt
backend/.venv/bin/python -m pip check
```

On Windows, use `py -3.14 -m venv backend/.venv` and replace `backend/.venv/bin/python` with `backend\.venv\Scripts\python.exe`.

Create a root `.env` from `.env.example` for a fresh checkout. Set `SORALINK_CREW_CODE` to a private local PIN of at least four characters. Shell environment variables take precedence over `.env`. For production, set a strong `SORALINK_SECRET_KEY` and restrict `SORALINK_CORS_ORIGINS`.

The default database is `data/database/soralink.db`. The backend initializes its schema on startup. To seed demo invitations in a fresh development database, run:

```sh
backend/.venv/bin/python scripts/maintenance/seed_demo.py
```

The seed command inserts or refreshes demo invitations. Use the code it prints for a demo seat. Keep runtime databases, real credentials, and model weights out of version control.

## Run

Start each server from the project root in its own terminal.

```sh
backend/.venv/bin/python backend/run.py
npm --prefix frontend run dev
```

To start both in one terminal, run `python3.14 scripts/dev/run.py` or `py -3.14 scripts/dev/run.py` on Windows.

- Passenger portal [http://127.0.0.1:3000/](http://127.0.0.1:3000/)
- Crew portal [http://127.0.0.1:3000/crew](http://127.0.0.1:3000/crew)
- Flask health [http://127.0.0.1:5001/api/health](http://127.0.0.1:5001/api/health)
- Health through Vite [http://127.0.0.1:3000/api/health](http://127.0.0.1:3000/api/health)

Vite proxies `/api` and `/socket.io` to Flask on port 5001. Set `SORALINK_BACKEND_URL` if the Flask address changes. Paths in `SORALINK_DB_PATH`, `SORALINK_WHISPER_DIR`, and `SORALINK_CLASSIFIER_DIR` can be absolute or relative to the project root.

## Test

```sh
backend/.venv/bin/python -m pip install -r backend/requirements/dev.txt
backend/.venv/bin/python -m pytest backend/tests -q
backend/.venv/bin/python -m pip check
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

Pytest uses temporary databases. Set `SORALINK_DB_PATH` to a disposable SQLite backup for live smoke tests. See [developer setup](docs/setup/README.md) for the backup command.

## Optional local AI

The base install supports passenger and crew workflows without model packages. When Whisper is unavailable, voice uploads return HTTP 503. The browser still supports Web Speech recognition where available, editable transcript input, and JavaScript intent classification. The typed request sends its selected intent and currently omits its free-text note from the API payload.

Follow [model restoration](models/README.md) before enabling local inference.
