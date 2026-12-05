# SoraLink 空連
### Bringing passengers and cabin crew closer, even without the internet.

SoraLink is an offline-first in-flight communication platform that helps airline passengers communicate with cabin crew without relying on an internet connection.

Passengers can speak, type, or select a service request from their device. Cabin crew receive those requests through a central dashboard, where they can review, prioritise, acknowledge and respond to them.

The idea is straightforward: **make asking for help during a flight easier, regardless of language or connectivity.**

SoraLink runs on a local server connected to the aircraft's Wi-Fi network. Passengers and crew access the application from their own devices, while requests, notifications and AI processing remain within the local network.

---

## What can you do with SoraLink?

### Passenger experience

- Connect using a seat number and flight invitation code.
- Browse common in-flight services, such as water, blankets and pillows.
- Submit requests using voice or text.
- Have spoken requests transcribed and interpreted locally.
- Review and edit the transcript before sending.
- Confirm the intended request before it reaches the crew.
- Follow request progress and read crew responses.
- Receive cabin announcements on the passenger interface.

### Cabin crew experience

- Access a dedicated crew dashboard.
- View incoming passenger requests in one place.
- Identify urgent requests and prioritise the queue.
- Acknowledge and complete requests.
- Send responses to individual passengers.
- Record announcements using a microphone.
- Review automatically transcribed announcement text before broadcasting.
- Broadcast approved announcement cards.

### Local AI processing

SoraLink uses two locally hosted AI models:

- **Whisper Small:** Converts passenger and crew recordings into text.
- **SetFit:** Interprets passenger transcripts and suggests one of the application's predefined service categories.

Passengers review voice-generated requests before submission. Uncertain or potentially urgent suggestions require deliberate selection rather than being treated as confirmed requests.

The models run on the onboard server, not through an external AI API.

---

## Built around offline operation

Internet connectivity should not determine whether a passenger can ask for assistance.

SoraLink is designed around a local Wi-Fi network and an onboard server. The server hosts the application, handles communication between devices, stores request information and runs the AI models.

The internet uplink can be disconnected without interrupting the intended core workflow.

This is the central idea behind the project.

## How it works

```mermaid
flowchart TD
    P[Passenger Device]
    C[Crew Device]
    W[Aircraft Local Wi-Fi]
    S[Onboard SoraLink Server]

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

The passenger and crew applications share the same backend. Flask handles requests and authentication, SQLite stores application data, and Socket.IO delivers real-time updates between connected devices.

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
| Local security | HTTPS |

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
- Node.js 20.19+ or 22.12+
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

Do not commit this file.

### 5. Restore the local AI models

Download or restore the compatible Whisper Small and SetFit exports into their configured local directories.

The model files are intentionally excluded from GitHub because of their size.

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

The project includes backend and frontend tests.

```bash
backend/.venv-ai/bin/python -m pytest backend/tests -q
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

The automated tests use disposable databases and deterministic test fixtures where appropriate.

Actual inference should also be checked against the installed local models. Physical-device testing and network-isolation testing require separate verification.

See the [cabin testing checklist](docs/offline-cabin-test.md).

---

## Current limitations

SoraLink is an evolving prototype. Some areas still need further work:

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
