# SoraLink contributor guide

Read [README.md](README.md) for setup and [system architecture](docs/architecture/README.md) for entry points and data flow.

- React 19, Vite, TypeScript, and Tailwind CSS v4 live in `frontend/`. Start with `src/App.tsx`, then follow the relevant page, component, hook, or service. Run npm commands against `frontend/` and use the npm lockfile.
- Keep Tailwind CSS imports and global font rules in `frontend/src/index.css`. Put element-level defaults inside `@layer base` so utilities can override them.
- Flask starts from `backend/run.py`. The `soralink` package owns HTTP routes, session validation, application services, SQLite, and Socket.IO. Preserve the existing HTTP and event contracts during refactors.
- Keep inference behind the `soralink.ai` interfaces. Keep SQLite preview persistence and confirmation in the application service. The base runtime must work without model weights or the AI dependency stack.
- Use ports 5001 for Flask and 3000 for Vite. Route `/api` and `/socket.io` through the Vite origin. Use HTTPS or localhost for browser microphone access.
- Keep the application database, model weights, and environment secrets private. Use temporary databases for automated tests and a SQLite backup for live smoke tests.
- Use the smallest change that fulfills the task. Reuse existing behavior, check affected callers, and run focused tests, the backend suite, or the frontend build as appropriate.
- Use CodeGraph first when the project has an index. Use context-mode for large analysis and projectmem to record issues, attempts, decisions, and verified fixes.
