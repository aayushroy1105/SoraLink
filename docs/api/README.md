# REST and Socket.IO

Browser clients make same-origin requests. In development, Vite forwards `/api` and upgrades `/socket.io` WebSockets to Flask on port 5001. Keep those paths when configuring another reverse proxy.

- `POST /api/auth/passenger` and `POST /api/auth/crew` establish role-specific sessions. The server returns a session cookie and token.
- `GET /api/passenger/state` and `GET /api/crew/requests` return current snapshots.
- `POST /api/requests` creates card and typed requests. Crew acknowledges or completes through `/api/crew/requests/<id>/acknowledge` and `/complete`.
- `POST /api/voice_request` accepts multipart audio. With models available it creates a preview. `/api/voice_request/confirm` creates the request after passenger confirmation, and `/none_of_these` rejects the preview.
- `POST /api/crew/pa/broadcast` starts a preset PA announcement. `POST /api/crew/pa/end` ends it. The existing alias routes remain available.
- HTTP responses use `{ok: true, data: ...}` or `{ok: false, error: {code, message}}`.

Authenticated sockets receive `connection_ready` and may receive `state_resync_required` on reconnect. Crew receives `request_created`. The relevant passenger receives `request_updated` and `crew_reply`. Both sides can receive `pa_broadcast_created` and `pa_broadcast_ended`.

See [REST API contract](API_CONTRACT.md) and [Socket.IO event contract](SOCKET_EVENTS.md) for the detailed design. The active route registration and event handlers in `backend/soralink/` define the implementation.
