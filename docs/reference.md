# Reference

The detail of career-hub. Start with the [README](../README.en.md). The interface of the app is in Spanish.

**Local-first** web application that acts as the **Single Source of Truth (SSOT)** for your professional profile. It lets you curate CV views by target role, generate blocks ready to update LinkedIn (`linkedin_sync.md`) and publish a deterministic JSON contract (`data/profile.json`, schema `1.0.0`) to your orchestrator repository (`career-orchestrator`) with an atomic commit through the GitHub Git Data API, or in local **Dry-Run** mode.

## Architecture

```text
career-hub/
  backend/
    app/
      main.py                  # FastAPI entry point, local CORS and router registration
      config.py                # Settings with pydantic-settings (.env)
      db.py                    # SQLite engine, PRAGMA foreign_keys=ON and sessions
      models/                  # 11 SQLModel tables and cascade delete helpers
      contracts/profile_v1.py  # Strict Pydantic v2 contract (schema_version="1.0.0")
      api/                     # REST routers (profile, experiences, projects, education, certifications, skills, views, sync)
      services/
        exporter.py            # SQLite -> ProfileContractV1 -> deterministic JSON and SHA-256
        diff_engine.py         # Comparison with the last snapshot and linkedin_sync.md
        github_sync.py         # Atomic commit (Git Data API) and Dry-Run mode
    migrations/                # Alembic and the initial migration 0001_initial_schema
    scripts/seed.py            # Realistic sample data (idempotent)
    tests/                     # pytest suite (exporter, diff, CRUD and cascades, github_sync)
    pyproject.toml
  frontend/
    src/
      api/                     # Typed HTTP client and matching types
      components/              # Badge, Modal, SkillTagInput, Toast
      pages/                   # ProfileEditor, ViewBuilder, PreviewPane, SyncCenter
  .env.example
  Makefile
```

## Requirements

- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/) (or `pip` with a virtual environment)
- **Node.js 20+** and `npm`
- *(Optional)* `make` to run the shortcuts of the `Makefile`

## Local installation and start

### 1. Set the environment variables

Copy `.env.example` to `.env` in the root of the repository:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 2. Install the dependencies (backend and frontend)

With `make`:

```bash
make install
```

Or by hand:

```bash
# Backend with uv (recommended)
uv sync --directory backend --python 3.12 --extra dev

# Backend with pip instead
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cd ..

# Frontend
npm --prefix frontend install
```

### 3. Run the SQLite migrations and load the sample data

```bash
make migrate
make seed
```

Or by hand from `backend/`:

```bash
uv run --directory backend alembic upgrade head
uv run --directory backend python scripts/seed.py
```

The local database is created at `backend/data/career.db` (excluded in `.gitignore`). The `seed.py` script is **idempotent**: you can run it several times without duplicating records.

### 4. Start the development servers

In one terminal (backend at `http://127.0.0.1:8000`, Swagger at `/docs`):

```bash
make dev-back
```

In another terminal (frontend at `http://localhost:5173`):

```bash
make dev-front
```

### 5. Run tests and checks

```bash
make test          # pytest in backend/tests/
make lint          # ruff check in backend
make build-front   # tsc -b && vite build in frontend/
```

## Environment variables (`.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | `sqlite:///data/career.db` | SQLite URL, relative to `backend/` or absolute, or the `postgresql://` address of your profile in the cloud. |
| `EXPORTS_DIR` | No | `exports` | Local folder relative to `backend/` where Dry-Run mode writes (`backend/exports/`). |
| `CORS_ORIGINS` | No | `["http://localhost:5173","http://127.0.0.1:5173"]` | JSON list of the origins FastAPI allows. |
| `GITHUB_TOKEN` | Only `github` mode | *(empty)* | GitHub fine-grained personal access token. |
| `ORCHESTRATOR_REPO` | Only `github` mode | `owner/career-orchestrator` | Target repository in `owner/repo` format. |
| `ORCHESTRATOR_BRANCH` | No | `main` | Target branch where the atomic commit is made. |
| `GITHUB_API_BASE` | No | `https://api.github.com` | Base URL of the GitHub REST API. |
| `JOB_HUNTER_DATABASE_URL` | Only the Ofertas (openings) screen | *(empty)* | PostgreSQL address of `job-hunter` (the same value as its `DATABASE_URL` secret). It holds a password: keep it only in `.env`. Do not put it in `DATABASE_URL`, which is the database of your profile. |
| `HOSTED`, `PUBLIC_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAIL`, `SESSION_SECRET` | Only the server on the internet | `HOSTED=false` | Google sign-in for a single account. |
| `VITE_API_BASE_URL` | No | `http://127.0.0.1:8000` | Base URL the frontend calls (the Vite `/api` proxy also works). |

## Use it on the phone

career-hub can be published on the internet, with access only for your Google account, and installed on the phone as an app. The steps are in [`cloud-setup.md`](cloud-setup.md).

## Create a GitHub fine-grained token with minimum permissions

To publish straight to your orchestrator repository (`data/profile.json` and `outputs/linkedin_sync.md` in one atomic commit) without exposing other repositories:

1. Open **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Press **Generate new token**.
3. Set:
   - **Token name:** `career-hub-local-sync`
   - **Expiration:** 90 days (rotating it periodically is recommended)
   - **Repository access:** select **Only select repositories** and choose only your `career-orchestrator` repository.
4. In **Repository permissions**, grant only:
   - **Contents:** `Read and write` *(needed to read `git/ref`, create blobs, trees and commits, and update the branch reference)*.
   - **Metadata:** `Read-only` *(selected automatically by GitHub)*.
   - Leave every other permission in **No access**.
5. Press **Generate token**, copy the token (`github_pat_...`) and paste it in your local `.env` file:

```env
GITHUB_TOKEN=github_pat_xxxxxxxxxxxxxxxxxxxxxxxxx
ORCHESTRATOR_REPO=tu-usuario/career-orchestrator
ORCHESTRATOR_BRANCH=main
```

> **Dry-Run mode without credentials:** if you leave `GITHUB_TOKEN` empty, you can use the button **Exportar en este equipo** (export on this computer, Dry-Run) on the Publicar (publish) screen. It writes `backend/exports/data/profile.json` and `backend/exports/outputs/linkedin_sync.md` and keeps the snapshot with `mode="dry_run"` to work out real differences in later edits.

## Deterministic contract and sync flow

- **Determinism:** `exporter.py` orders experiences (current first, dates descending, `id` ascending), achievements (`priority_weight` descending, `id` ascending), projects, education, certifications, skills and views strictly. It serializes with `sort_keys=True` and 2 spaces of indentation.
- **Real change detection:** the `SHA-256` hash is computed without `generated_at`. Exporting again with no content change gives the same hash and avoids empty commits or noise in Git.
- **Atomic GitHub commit:** `github_sync.py` runs the sequence `GET ref -> GET commit -> POST blobs -> POST tree -> POST commit -> PATCH ref` to upload `data/profile.json` and `outputs/linkedin_sync.md` in one commit without touching your local working tree.
