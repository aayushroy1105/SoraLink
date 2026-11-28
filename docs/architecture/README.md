# System architecture

The passenger and crew screens share one React app. Vite serves both routes and proxies relative REST and Socket.IO paths to Flask. Passenger and crew sessions authenticate through Flask. The HTTP client sends role-specific tokens, and the socket uses the corresponding session token or cookie to join its server-assigned rooms.

```mermaid
flowchart LR
    Passenger[Passenger screen] --> Vite[Vite origin]
    Crew[Crew dashboard] --> Vite
    Vite --> HTTP[Flask HTTP routes]
    Vite <--> Live[Socket.IO]
    HTTP --> Services[Application services]
    HTTP --> Voice[Voice inference pipeline]
    Services --> SQLite[(SQLite)]
    HTTP --> Live
```

`backend/soralink/__init__.py` creates the Flask application, initializes SQLite and Socket.IO, and registers HTTP route groups. `routes/` validates HTTP input and translates service results. `auth/` handles credentials and sessions. `services/` owns requests, voice preview ownership and expiry, and announcement persistence. `database/` contains connection management, initialization, transactions, and schema. `realtime/` owns connection authentication, room assignment, and shared notifications.

SQLite runs in WAL mode. Request creation commits before broadcasting. The frontend recovers state through REST snapshots and reconnect events, with polling as a fallback. Flask continues to serve its existing compatibility templates on direct `/`, `/login`, `/passenger`, and `/crew` requests. Use Vite for the React UI.

Read [database contract](DATABASE_CONTRACT.md), [API and events](../api/README.md), and [AI architecture](../ai/README.md). The master implementation plan, decisions, and test plan record prior design work. Use this page and [developer setup](../setup/README.md) for the current layout and commands.
