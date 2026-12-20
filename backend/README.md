# Backend (`career-hub`)

Python 3.12+ FastAPI and SQLModel service managing the local SQLite Single Source of Truth (`backend/data/career.db`), deterministic JSON contract export (`ProfileContractV1`), diff calculation (`linkedin_sync.md`), and atomic GitHub / Dry-Run publishing.

## Structure

- `app/main.py`: FastAPI application factory, CORS, health check, and router registration.
- `app/config.py`: `pydantic-settings` configuration loaded from `.env`.
- `app/db.py`: SQLite engine with `PRAGMA foreign_keys=ON` and WAL mode.
- `app/models/`: 11 SQLModel tables and transactional cascade-delete helpers.
- `app/contracts/profile_v1.py`: Strict Pydantic v2 exported contract (`schema_version = "1.0.0"`).
- `app/services/`: Deterministic exporter, diff engine, and GitHub Git Data API / Dry-Run sync.
- `app/api/`: REST routers for profile, experiences, projects, education, certifications, skills, views, and sync.
- `migrations/`: Alembic configuration and initial schema migration (`0001_initial_schema`).
- `scripts/seed.py`: Idempotent sample seed script.
- `tests/`: `pytest` test suite covering exporter determinism, diff generation, CRUD + cascades, and mocked GitHub atomic commits.

## Commands

```powershell
# Migrate database
.\.venv\Scripts\alembic.exe upgrade head

# Run development server
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000

# Run tests and linter
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\ruff.exe check app scripts tests
```
