# Developer setup

Use the [root README](../../README.md#getting-started) for dependency installation and demo invitations. Start with [.env.example](../../.env.example). Flask and the seed script load the root `.env`. Vite reads the root environment for its bind address, port, TLS paths, and proxy target. Shell values override file values. Database and model path overrides can be absolute or relative to the project root.

## Loopback development

Use two terminals in the clone root. To test local inference, run the AI Python interpreter. For a base install, use `backend/.venv/bin/python`.

```bash
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 SORALINK_DEBUG=0 \
  SORALINK_COOKIE_SECURE=0 SORALINK_CORS_ORIGINS=http://127.0.0.1:3000 \
  backend/.venv-ai/bin/python backend/run.py
```

```bash
npm --prefix frontend run dev
```

Use `http://127.0.0.1:3000/` for passengers and `http://127.0.0.1:3000/crew` for crew. This profile assumes the default Vite loopback bind and no TLS variables. Check `/api/health` through Vite. Stop both servers with Ctrl-C. Use the [LAN HTTPS guide](NETWORK_SETUP.md) for phones or a certificate configured for the LAN IP.

Login allows five failed attempts within a minute per client address and role, then applies a one-minute cooldown. IPv6 clients are grouped by `/64`. Vite replaces the client-address header using the TCP connection address. Keep Flask bound to loopback when using the local proxy. Attempts reset when Flask restarts.

The browser retains a passenger bearer token across reloads and a crew bearer token for the tab. It fetches authenticated request data from the cabin server and keeps the data in memory. If logout cannot reach Flask, the browser clears its token and reports that server-side revocation is unconfirmed. The HTTP-only cookie can remain until the server clears it or it expires. The UI requires its bearer token before it restores a session. A cookie-only design would need an explicit way to isolate passenger and crew roles in the same browser.

## Cabin seats and demo invitations

The crew map uses the project's simulated 32-row cabin, with seat groups ABC and DEF. The shared [cabin catalog](../../data/catalog/cabin.json) also defines which seats the login screens and backend accept.

To add missing invitations to an existing **local demo database**, run the following from the clone root:

```bash
backend/.venv-ai/bin/python scripts/maintenance/seed_demo.py
```

New demo seats use `DEMO-<seat>`, such as `DEMO-24C`. The standard demo code for `18A` is `0000`. The seed leaves existing codes and inactive invitations intact. Each login still requires an active invitation for that seat.

For a demo database where mapped invitations were disabled by mistake, add `--reactivate` to the same command. This reactivates mapped invitations while preserving their stored codes and existing requests.

## Disposable smoke-test database

Point `SORALINK_DB_PATH` at a fresh path under a temporary directory before seeding and starting Flask. For a smoke test that needs existing data, make a SQLite backup to a private temporary path using the SQLite shell or its Python backup API. SQLite's backup API includes committed WAL changes. Use synthetic data for public demos.

Run [the quality checks](../../README.md#test) before publishing changes.
