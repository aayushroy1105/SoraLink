# REST and Socket.IO

Browser clients make same-origin requests. In development, Vite forwards `/api` and upgrades `/socket.io` WebSockets to Flask on port 5001. Keep those paths when configuring another reverse proxy.

- `POST /api/auth/passenger` and `POST /api/auth/crew` establish role-specific sessions. The server returns a session cookie and token.
- `GET /api/passenger/state` and `GET /api/crew/requests` return current snapshots.
- `POST /api/requests` creates card and typed requests. Crew acknowledges or completes through `/api/crew/requests/<id>/acknowledge` and `/complete`.
- `POST /api/voice_request` accepts multipart audio and creates a session-owned preview. `/api/voice_request/select` accepts the preview ID, exact transcript, offered intent ID and deliberate action (`choose` or `accept_suggestion`), then issues a selection ID.
- `POST /api/voice_request/confirm` accepts the preview ID, exact transcript, selected intent ID and selection ID. It commits the request, creation event and receipt together. A valid identical retry returns the saved receipt.
- `POST /api/voice_request/invalidate` closes a preview after editing. `/api/voice_request/reclassify` validates the original preview and produces a new server preview from the edited transcript. `/api/voice_request/none_of_these` rejects the preview.
- `POST /api/crew/pa/broadcast` starts a preset PA announcement. `POST /api/crew/pa/end` ends it. The existing alias routes remain available.
- HTTP responses use `{ok: true, data: ...}` or `{ok: false, error: {code, message}}`.

Authenticated sockets receive `connection_ready` and may receive `state_resync_required` on reconnect. Crew receives `request_created`. The relevant passenger receives `request_updated` and `crew_reply`. Both sides can receive `pa_broadcast_created` and `pa_broadcast_ended`.

Socket.IO emits are best effort after commit. Use the passenger and crew snapshots to reconcile after a missed notification or restart. A creation notification carries a stable event ID. The experimental outbox stays disabled.

See [REST API contract](API_CONTRACT.md) and [Socket.IO event contract](SOCKET_EVENTS.md) for the detailed design. The active route registration and event handlers in `backend/soralink/` define the implementation.
