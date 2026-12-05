# SoraLink 空連
### Bringing passengers and cabin crew closer, even without the internet.

SoraLink is an offline-first portfolio prototype for passenger requests and cabin announcements over a local Wi-Fi network.

Passengers can speak, type, or select a service request from their device. Cabin crew receive those requests through a central dashboard, where they can review, prioritise, acknowledge and respond to them.

The idea is straightforward: **make asking for help during a flight easier, regardless of language or connectivity.**

In the demo, passengers and crew open the application on devices connected to the same Wi-Fi network. A local server handles requests, notifications, and AI inference.

---

## What can you do with SoraLink?

### Passenger experience

- Connect using a seat number and flight invitation code.
- Browse common in-flight services, such as water, blankets and pillows.
- Submit requests using voice or text.
- Have spoken requests transcribed and interpreted locally.
- Review and edit the transcript before sending.
- Confirm the intended request before it reaches the crew.
- Follow request progress and read crew responses. Cancel pending, unassigned requests.
- Receive cabin announcements on the passenger interface.

### Cabin crew experience

- Access a dedicated crew dashboard.
- View incoming requests in a shared queue and select seats on a simulated 192-seat cabin map.
- Identify urgent requests and prioritise the queue.
- Acknowledge and complete requests.
- Send responses to individual passengers.
- Record announcements using a microphone.
- Review automatically transcribed announcement text before broadcasting.
- Broadcast approved announcement cards.

### Languages

The interface and approved content support English, Japanese, Traditional Chinese, Hindi, Tamil, and Marathi. Browser playback depends on an installed local voice for the selected language.

### Local AI processing

SoraLink uses two locally hosted AI models:

- **Whisper Small:** Converts passenger and crew recordings into text.
- **SetFit:** Interprets passenger transcripts and suggests one of the application's predefined service categories.

Passengers review voice-generated requests before submission. Uncertain or potentially urgent suggestions require deliberate selection rather than being treated as confirmed requests.

Both models load from local files on the SoraLink server. The application does not use an external AI API for inference.

---

## Built around offline operation

Internet connectivity should not determine whether a passenger can ask for assistance.

Once dependencies and model exports are installed, the server hosts the application, handles communication between devices, stores requests, and runs the models over local Wi-Fi.

Core workflows require access to the cabin server. Chrome tests blocked external browser requests while exercising local inference and request delivery. Physical WAN-disconnected testing remains on the checklist.

## How it works

```mermaid
flowchart TD
    P[Passenger Device]
    C[Crew Device]
    W[Local Wi-Fi]
    S[Vite frontend and local proxy]

    P --> W
    C --> W
    W --> S

    S --> API[Flask Backend]
    API --> DB[(SQLite Database)]
    API --> AI[Local AI Engine]
    API --> RT[Socket.IO]

    AI --> WH[Whisper Small]
    AI --> SF[SetFit Classifier]

    RT --> P
    RT --> C
```

The passenger and crew interfaces share one backend. Vite serves the frontend and proxies API and Socket.IO traffic to Flask. Flask authenticates passenger and crew sessions and handles requests, SQLite stores application data, and Socket.IO delivers real-time updates.

For a more detailed breakdown, see the [architecture documentation](docs/architecture/README.md).

---

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS v4 |
| Backend | Python, Flask |
| Real-time communication | Flask-SocketIO, Socket.IO Client |
| Database | SQLite |
| Speech recognition | Faster-Whisper |
| Intent classification | SetFit |
| Deployment network | Local Wi-Fi |
| Browser access for LAN demos | Local HTTPS through Vite |

## Project structure

```text
SoraLink/
│
├── backend/
│   ├── soralink/
│   │   ├── ai/
│   │   ├── database/
│   │   ├── realtime/
│   │   ├── routes/
│   │   └── services/
│   ├── requirements/
│   └── tests/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   └── services/
│   └── vite.config.ts
│
├── data/
│   └── catalog/
│
├── docs/
│   ├── ai/
│   ├── api/
│   ├── architecture/
│   └── setup/
│
├── models/
│   └── README.md
│
├── scripts/
│
└── README.md
```

Local model weights, virtual environments, credentials and runtime databases are kept outside version control.

---

## Getting started

The following instructions describe the current development setup. The MacBook-based offline configuration uses Python 3.13 and Node.js.

### Prerequisites

- Python 3.13
- Node.js 20.19.x or later in the 20.x series, or Node.js 22.12 and later
- npm
- Git
- Locally available Whisper and SetFit model exports for voice inference

### 1. Clone the repository

```bash
git clone https://github.com/aayushroy1105/SoraLink.git
cd SoraLink
```

### 2. Install frontend dependencies

```bash
(cd frontend && npm ci)
```

### 3. Prepare the Python environment

```bash
python3.13 -m venv backend/.venv-ai

backend/.venv-ai/bin/python -m pip install \
-r backend/requirements/ai-inference.txt \
-r backend/requirements/dev.txt

backend/.venv-ai/bin/python -m pip check
```

### 4. Configure the application

```bash
cp .env.example .env
```

Set your own secret key and crew credentials in `.env`.

Keep this file private. For a new local demo database, seed the sample seat invitations from the project root.

```bash
backend/.venv-ai/bin/python scripts/maintenance/seed_demo.py
```

See the [developer setup guide](docs/setup/README.md#cabin-seats-and-demo-invitations) for demo sign-in and disposable database setup.

### 5. Restore the local AI models

Download or restore the compatible Whisper Small and SetFit exports into their configured local directories.

The model exports stay outside Git. Use a trusted copy of the trained SetFit export to reproduce the same classifications.

Follow the [model setup guide](models/README.md) to verify the exports and check model readiness.

---

## Running SoraLink

SoraLink can be run locally using two terminals.

For the MacBook and mobile-device demonstration, the first terminal runs Flask and the second runs Vite over HTTPS.

See the [network setup guide](docs/setup/NETWORK_SETUP.md) for the complete commands, certificate installation and configuration.

Once both services are running, open:

| Interface | Address |
|---|---|
| Passenger | `https://LAN_IP:3000/` |
| Cabin crew | `https://LAN_IP:3000/crew` |

Connect all devices to the same Wi-Fi network.

For microphone access on mobile browsers, the HTTPS certificate authority must be trusted on each device and microphone permission must be granted.

The current development deployment uses Vite as the frontend server. It is intended for local testing and demonstrations, not as a production aircraft deployment.

---

## Running tests

Run the backend test suite, then check the frontend types and production build.

```bash
backend/.venv-ai/bin/python -m pytest backend/tests -q
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

The automated tests use disposable databases and deterministic test fixtures where appropriate.

Actual inference should also be checked against the installed local models. Physical-device testing and network-isolation testing require separate verification.

See the [cabin testing checklist](docs/offline-cabin-test.md).

---

## Security and limitations

Passenger sign-in checks a seat invitation. Crew sign-in checks a privately configured credential. The backend applies role and seat authorization, throttles failed logins, and expires or revokes sessions and their Socket.IO connections. Use a trusted LAN and synthetic request data for demos.

Open verification and operational limits include the following.

- Physical iPhone and Android verification across different devices.
- Broader testing with the router's internet connection disconnected.
- Cancellation is available while a request is pending and unassigned.
- Demo invitation codes are public fixtures. Use synthetic request data and keep demo access on a trusted local network.
- Reply and announcement playback requires a local voice for the selected language. Text remains available when a device lacks a compatible voice.
- Persistence of custom multilingual announcement variants across server restarts.
- Further evaluation of multilingual and urgent-intent classification.
- Accessibility testing with actual screen readers and human language reviewers.

The system is not an airline-certified service and should not replace direct communication with cabin crew, particularly during emergencies.

---

## Documentation

For anyone interested in exploring the implementation:

- [Application architecture](docs/architecture/README.md)
- [AI inference and model setup](docs/ai/README.md)
- [Intent catalogue](docs/ai/INTENT_CATALOG.md)
- [API documentation](docs/api/README.md)
- [Database documentation](docs/architecture/DATABASE_CONTRACT.md)
- [Developer setup](docs/setup/README.md)
- [Network and HTTPS setup](docs/setup/NETWORK_SETUP.md)
- [Offline cabin testing](docs/offline-cabin-test.md)

---

## About the project

SoraLink explores how locally hosted AI and a simple cabin network can make in-flight passenger assistance more accessible.

Rather than assuming every passenger has internet access, the project puts the processing and communication infrastructure on the local network.

**One cabin network. One shared system. A simpler way for passengers and crew to communicate.**
