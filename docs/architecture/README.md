# System architecture

The [project overview](../../README.md#architecture) shows the overall system. Passenger and crew screens share one React app. Vite serves the UI and forwards API calls and Socket.IO polling to Flask.

## Passenger requests and voice review

```mermaid
flowchart TD
    Start["Authenticated passenger"] --> Visual["Card or typed request"]
    Start --> Record["Record with MediaRecorder"]
    Record --> Upload["POST /api/voice_request"]
    Upload --> Whisper["Local Whisper transcribes audio"]
    Whisper --> SetFit["Local SetFit scores intents and checks urgent cues"]
    SetFit --> Preview["Store session-owned preview in SQLite"]
    Preview --> Review["Review transcript and accept or choose intent"]
    Review -->|"Edit transcript"| Choose["Choose an intent explicitly"]
    Review -->|"Confirm"| Confirm["POST /api/voice_request/confirm"]
    Choose -->|"Confirm"| Confirm
    Visual --> Direct["POST /api/requests"]
    Direct --> Commit["Create or deduplicate durable request"]
    Confirm --> Commit
    Commit --> Queue["Notify the crew queue after commit"]
```

The voice upload creates a preview. Explicit confirmation checks ownership and expiry and writes the request and preview consumption in one SQLite transaction. Rejecting the preview routes the passenger to manual input. SQLite WAL mode lets readers continue during request writes.

## Crew announcements

```mermaid
flowchart TD
    Crew["Authenticated crew browser"] --> Record["Record with MediaRecorder"]
    Crew --> Preset["Select a preset card"]
    Crew --> Draft["Edit announcement draft"]
    Record --> Upload["POST /api/crew/pa/transcribe"]
    Upload --> Whisper["Local Whisper"]
    Whisper -->|"Transcript"| Draft
    Whisper -->|"Failure"| Preserve["Keep current draft"]
    Draft -->|"Broadcast reviewed text"| Custom["POST /api/crew/pa/voice_broadcast"]
    Preset --> Standard["POST /api/crew/pa/broadcast"]
    Custom --> Store["Persist active announcement in SQLite"]
    Standard --> Store
    Store --> Notify["Socket.IO updates passenger banner"]
```

Recording transcribes into the editable draft. Crew must broadcast the reviewed text. Devices with a matching on-device voice can read the banner aloud.

## Offline cabin deployment

```mermaid
flowchart LR
    P["Passenger phone browser"] <-->|"Cabin Wi-Fi"| Vite
    C["Crew browser on phone or MacBook"] <-->|"Cabin Wi-Fi or local interface"| Vite
    subgraph Mac["MacBook cabin host"]
        Vite["Vite HTTPS on LAN IP port 3000"]
        Vite <-->|"Loopback HTTP port 5001"| Flask["Flask and Flask-SocketIO"]
        Flask --> SQLite[("Local SQLite")]
        Flask --> Models["Local Whisper and SetFit exports"]
    end
```

Flask assigns rooms after authenticating the session. The frontend uses HTTP long-polling for Socket.IO and fetches REST snapshots after reconnecting. Flask's direct HTML routes serve compatibility templates. Use the Vite origin for the React portals.

See the [database contract](DATABASE_CONTRACT.md), [API and events](../api/README.md), [AI runtime](../ai/README.md), and [network setup](../setup/NETWORK_SETUP.md). The [master plan](MASTER_IMPLEMENTATION_PLAN.md), [decisions](DECISIONS.md), and [test plan](TEST_PLAN.md) record design history.
