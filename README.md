# SoraLink

SoraLink connects airline passengers and cabin crew over a cabin Wi-Fi network. Its goal is to let passengers ask for help across language barriers and give crew one queue for prioritizing and responding to requests. The host serves the application, runs speech and intent inference, and stores cabin state locally. Devices need access to the cabin host during operation. The network can operate with its internet uplink disconnected.

## What it does

- **Passenger portal** at `/`. Sign in with a seat invitation. Use service cards, type a request, or record speech. Review and edit the voice transcript, choose an intent when needed, and confirm before sending. Track request status, read crew replies, and receive cabin announcements.
- **Crew portal** at `/crew`. Sign in with the configured crew code. Review the queue, acknowledge and complete requests, and send catalog replies. Broadcast a preset announcement or record speech, review the locally transcribed draft, and send the confirmed text.
- **Live updates and recovery.** Socket.IO sends role-scoped notifications. REST reloads authoritative state from SQLite after reconnecting.
- **Local voice.** Whisper Small through Faster-Whisper transcribes audio. SetFit scores the [15 frozen intents](docs/ai/INTENT_CATALOG.md). Urgent and ambiguous voice previews require a deliberate choice. Browser read-aloud uses installed on-device voices when available.

## Architecture

The browser loads React 19 and TypeScript from Vite. Vite proxies `/api` and `/socket.io` to Flask. Flask-SocketIO uses polling from the browser, SQLite stores sessions and application state, and the Python inference adapters load local exports.

```mermaid
flowchart LR
    Passenger["Passenger browser"] --> Vite["React via Vite"]
    Crew["Crew browser"] --> Vite
    Vite -->|"/api"| Flask["Flask routes and authentication"]
    Vite <-->|"/socket.io polling"| Socket["Flask-SocketIO"]
    Flask --> Services["Request, preview and announcement services"]
    Services --> DB[("SQLite in WAL mode")]
    Flask --> Whisper["Faster-Whisper Small"]
    Flask --> SetFit["SetFit intent classifier"]
    Flask -->|"Notify after commit"| Socket
```

See the [architecture guide](docs/architecture/README.md) for the three workflow and deployment diagrams. See [AI inference](docs/ai/README.md) and [API and events](docs/api/README.md) for runtime details.

## Install

The MacBook voice configuration uses **Python 3.13.18** and `backend/.venv-ai`. Use Node.js 20.19+ or 22.12+ on a Vite-supported Node.js release and npm. Install dependencies and provision model files while connected. Run commands from the clone root.

```bash
npm --prefix frontend ci
python3.13 -m venv backend/.venv-ai
backend/.venv-ai/bin/python -m pip install -r backend/requirements/ai-inference.txt -r backend/requirements/dev.txt
backend/.venv-ai/bin/python -m pip check
cp -n .env.example .env
```

Set a private `SORALINK_CREW_CODE` of at least four characters and a strong random `SORALINK_SECRET_KEY` in the root `.env`. Set `SORALINK_COOKIE_SECURE=1` for the LAN HTTPS setup. Shell values override `.env`. SQLite initializes at startup under `data/database/`. To create invitations in a fresh demo database, run the seed script and use one of its printed seat invitations.

```bash
backend/.venv-ai/bin/python scripts/maintenance/seed_demo.py
```

Restore the complete Whisper Small and SetFit exports under `models/` and run the offline readiness probe. The trained SetFit export is a separate local artifact. A fresh clone needs access to that export to run the same classifier. [Model installation and verification](models/README.md)

For a lightweight development session with cards, typed requests, and typed or preset announcements, install `backend/requirements/base.txt` into `backend/.venv`. Microphone inference requires the AI dependencies and local exports.

## Run on a MacBook and phone

Connect all devices to the same Wi-Fi network. Use both terminals in the clone root. The [network guide](docs/setup/NETWORK_SETUP.md) contains the exact startup commands, certificate setup, renewal steps, and shutdown instructions.

1. Start Flask on loopback port **5001** with `HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`, and the HTTPS LAN origin in `SORALINK_CORS_ORIGINS`.
2. Start Vite HTTPS on the MacBook’s Wi-Fi IP and port **3000** using `frontend/.env-cabin-tls/server.pem` and `server.key`.
3. Open `https://LAN_IP:3000/` for passengers and `https://LAN_IP:3000/crew` for crew on **all** devices. Trust the test CA and grant microphone permission on each recording device.
4. To stop, press Ctrl-C in the Vite terminal, then in the Flask terminal.

The certificate identifies the current LAN IP in its Subject Alternative Name (SAN). After a Wi-Fi IP change, issue a replacement leaf certificate with the new IP using the existing CA and restart both servers with the new address. The loopback HTTP URL is a separate origin and bypasses this HTTPS listener and trust setup.

For a single-device development session on HTTP loopback, see [developer setup](docs/setup/README.md).

## Test

```bash
backend/.venv-ai/bin/python -m pytest backend/tests -q
npm --prefix frontend run typecheck
npm --prefix frontend run build
git -c core.whitespace=cr-at-eol diff --check
```

Pytest uses temporary SQLite databases and deterministic inference fixtures. Run the [offline model probe](models/README.md) for actual inference and the [cabin Wi-Fi checklist](docs/offline-cabin-test.md) for browser, reconnect, and physical-device verification.

## Limitations and troubleshooting

- **Device cannot load a page.** Check the host IP, the Vite bind address, the macOS firewall, and Wi-Fi client isolation. Request `/api/health` through Vite to verify the proxy.
- **Microphone unavailable.** Check the trusted HTTPS origin, browser permissions, and MediaRecorder support. Service cards and typed requests stay available while microphone access is unavailable.
- **Voice returns 503.** Check the local model paths and run the readiness probe. Longer clips, background noise, and accents affect inference. Review the transcript and use a card or typed request when appropriate.
- **Socket.IO rejects the origin.** Match the exact browser scheme, IP, and port to `SORALINK_CORS_ORIGINS`. Reload through the LAN URL after changing the configuration.
- **Read-aloud is silent.** Install a matching on-device voice and check browser audio permissions. Announcement text and crew replies remain visible.
- **Request cancellation.** The passenger cancel control changes the local display. It does not cancel the crew queue entry.
- **Announcement variants.** SQLite persists the primary custom announcement text. Additional language variants may fall back after a server restart.
- **Prototype scope.** Use synthetic passenger data and local demo invitations. This prototype has no airline certification. Contact cabin crew directly for urgent assistance.

Keep credentials, local model weights, TLS private material, and runtime SQLite files outside version control.
