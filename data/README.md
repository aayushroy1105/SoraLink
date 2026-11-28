# Data

`catalog/` contains the versioned intent, crew reply, and announcement card definitions.

`database/soralink.db` is the default runtime SQLite database. Set `SORALINK_DB_PATH` to select another file. Keep the database and its WAL and shared-memory sidecars private and outside version control. For a verified copy, stop the app for a full checkpoint and use SQLite’s backup API. See [developer setup](../docs/setup/README.md).
