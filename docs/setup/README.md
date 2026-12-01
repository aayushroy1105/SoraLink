# Developer setup

Use the [root README](../../README.md#install) for dependency installation and demo invitations. Start with [.env.example](../../.env.example). Flask and the seed script load the root `.env`. Vite reads the root environment for its bind address, port, TLS paths, and proxy target. Shell values override file values. Database and model path overrides can be absolute or relative to the project root.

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

## Disposable smoke-test database

Point `SORALINK_DB_PATH` at a fresh path under a temporary directory before seeding and starting Flask. For a smoke test that needs existing data, make a SQLite backup to a private temporary path using the SQLite shell or its Python backup API. SQLite's backup API includes committed WAL changes. Use synthetic data for public demos.

Run [the quality checks](../../README.md#test) before publishing changes.
