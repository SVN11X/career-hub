# How career-hub works

## End-to-end flow

1. The browser UI (`frontend/src/App.tsx`) connects over HTTP to the local FastAPI backend (`backend/app/main.py`) via `frontend/src/api/client.ts`.
2. Users edit master records (identity with links and languages, experiences, inline achievements with an optional date, projects, education, certifications with an optional paid or free type, skills) in `ProfileEditor.tsx` and target CV views in `ViewBuilder.tsx`. Every screen and every section of Perfil has an address after the `#`, listed in `frontend/src/content/routes.ts`, so reload and the Back button work.
3. FastAPI routers (`backend/app/api/*.py`) persist changes to SQLite (`backend/data/career.db`) through SQLModel (`backend/app/models/`), enforcing `PRAGMA foreign_keys=ON` and transactional cascade deletes for polymorphic links (`achievements`, `item_skills`, `view_selections`).
4. `backend/app/services/exporter.py` reads SQLite, sorts every collection deterministically, validates the payload against `ProfileContractV1` (`backend/app/contracts/profile_v1.py`), serializes JSON (`sort_keys=True`, 2-space indent), and computes the SHA-256 hash excluding `generated_at`.
5. `backend/app/services/diff_engine.py` compares the compiled payload against the latest row in `publish_snapshots` and builds structured diff items plus the generated LinkedIn sync Markdown containing only modified LinkedIn sections.
6. `backend/app/services/github_sync.py` publishes the generated profile JSON and LinkedIn sync Markdown either locally to the gitignored exports folder (`mode="dry_run"`) or via an atomic 6-step GitHub Git Data API commit (`mode="github"`), then stores a new `publish_snapshots` audit record.

```mermaid
flowchart LR
  UI["React Frontend (frontend/src/)"] --> API["FastAPI Routers (backend/app/api/)"]
  API --> DB["SQLite SSOT (career.db)"]
  DB --> EXP["Exporter (services/exporter.py)"]
  EXP --> DIFF["Diff Engine (services/diff_engine.py)"]
  DIFF --> SYNC["GitHub / Dry-Run Sync (services/github_sync.py)"]
  SYNC --> LOCAL["Local Exports (dry-run output)"]
  SYNC --> GH["career-orchestrator (GitHub Git Data API)"]
```

## Importing a LinkedIn data export

1. The owner downloads their own export from LinkedIn and uploads the zip or its CSV files in the Importar screen (`frontend/src/pages/ImportCenter.tsx`). The browser sends them as base64 inside JSON to `POST /api/import/linkedin/preview` in `backend/app/api/imports.py`. LinkedIn's "Perfil" option only includes `Profile.csv` (checked with a real export on 2026-12-21), so positions, education, skills and certifications need the larger archive.
2. `backend/app/services/linkedin_import.py` reads only `Profile.csv`, `Positions.csv`, `Education.csv`, `Certifications.csv` and `Skills.csv`, ignores every other file, and compares them with the data in SQLite. The result lists new items, matched items with the fields that differ, and career-hub items missing from LinkedIn. The export drops every line break from text fields, so text comparisons ignore spacing and bullet marks. Education and certifications still match when career-hub adds text in parentheses to the name, such as an acronym or an exam code like "(DP-700)". A real export of the larger archive on 2026-12-21 confirmed the headers of all five files. Its `Education.csv` has no field of study or grade column, so imported education leaves them empty.
3. The owner selects new items and `POST /api/import/linkedin/apply` creates only those records. A certification whose expiry date has passed is created as expired. It never updates or deletes an existing record. See `docs/decisions/0004-linkedin-export-import.md`.

## Choosing what a CV view has

The Vistas screen (`frontend/src/pages/ViewBuilder.tsx`) shows one view as a list of sections (`frontend/src/components/ViewSection.tsx`). The rules for marking, removing and moving items are in `frontend/src/content/view-draft.ts`. A view without marks means the whole active profile, so its items show as marked, and removing one marks the rest. A job and its achievements go together. `frontend/src/content/credential-kind.ts` tells certifications from accreditations and Microsoft Applied Skills by their official name, and Perfil uses it too.

## Openings from job-hunter

The Ofertas screen (`frontend/src/pages/OpeningsBoard.tsx`) shows the openings that job-hunter collects and scores. `GET /api/openings` in `backend/app/api/openings.py` reads them from the PostgreSQL database of job-hunter through `backend/app/services/job_hunter_db.py`, and `backend/app/services/openings.py` works out the real age and whether an opening is possibly closed. That is when the last hunt had not seen it for 2 days. LinkedIn and Indeed openings are searched only on the day they appear, so they count as possibly closed only when job-hunter expires them, after 21 days. The daily picks, the search and the technology counts are in `frontend/src/content/openings.ts`. The status buttons call `PUT /api/openings/{id}/status`, the only write. Nothing from this screen enters the profile. See `docs/decisions/0010-openings-from-job-hunter.md`.

## Hosted app and phone

With `HOSTED=true` the backend serves the app on the internet. `backend/app/auth.py` closes every API route except the health check and the session, and lets in one Google account. The phone installs the same app through `frontend/public/manifest.webmanifest`. `frontend/public/sw.js` keeps the last loaded data for reading without signal and never saves a change. Every device uses the database in `DATABASE_URL`, so a change shows on the others when they load again. `backend/scripts/copy_database.py` moves the data between SQLite and PostgreSQL and compares every row. Setup: `docs/cloud-setup.md`. Reasons: `docs/decisions/0011-hosted-app-and-phone.md`.

## Where to start reading

- Backend entry point: `backend/app/main.py`
- Relational schema and cascade deletes: `backend/app/models/entities.py`, `backend/app/models/views.py`, `backend/app/models/__init__.py`
- Export contract and determinism: `backend/app/contracts/profile_v1.py`, `backend/app/services/exporter.py`
- Frontend entry point and API client: `frontend/src/App.tsx`, `frontend/src/api/client.ts`

## JSON Resume export

`GET /api/sync/json-resume` compiles the contract and maps it to JSON Resume 1.0.0 in `backend/app/services/json_resume.py`. With `view_slug`, the view's headline, summary, selection and order apply. The file is served as an attachment (`resume-<slug>.json`) and is never stored, hashed or published. The preview page has a button for it.

## Parts and layout

- `backend/`: Python 3.12 FastAPI + SQLModel + Alembic service (`software` profile).
- `frontend/`: React 18 + Vite + TypeScript + Tailwind CSS web app (`web` profile).
- `docs/`: Goals, architecture overview, domain glossary, assumptions, and architectural decision records.
- `DESIGN.md`: Visual tokens, accessibility rules, light/dark themes, and motion policy.

## Generated CVs

The CV generados tab of Vista previa (`frontend/src/pages/GeneratedCvs.tsx`) shows the CVs that cv-generator made after the last publication. The backend (`backend/app/services/cv_releases.py`) reads the `latest` release of the private cv-generator repository with `CV_READ_TOKEN`, and `backend/app/api/cvs.py` gives it only to the signed-in owner (`docs/decisions/0015-private-cvs.md`). The full profile (the `default` view) goes first, then one card for each role. A selector on each card changes the style, from the `variants` list of the manifest. Each card opens or downloads the PDF and LaTeX files of that release. Nothing is copied into career-hub, so the tab needs signal. It compares the time of the CVs with the publications in `GET /api/sync/snapshots` to say when they are behind. Decisions: `docs/decisions/0012-show-generated-cvs.md` and `docs/decisions/0013-full-profile-and-cv-styles.md`.

## MCP server

`backend/app/mcp_server.py` lets an AI agent read the profile through the Model Context Protocol. It is read-only, uses stdio only and opens no network port. Its tools are `list_views`, `get_profile`, `get_quality_warnings` and `get_linkedin_diff`. It reads the same database as the API and never writes or publishes.

- Run it: `uv run --directory backend python -m app.mcp_server`
- Register it in Claude Code: `claude mcp add career-hub -- uv run --directory <path to backend> python -m app.mcp_server`

## How to run and verify

- Install: `make install`
- Migrate and seed: `make migrate && make seed`
- Run locally: `make dev-back` (port 8000) and `make dev-front` (port 5173)
- Verify backend: `make test` (`pytest`) and `make lint` (`ruff check`)
- Verify frontend: `make build-front` (`tsc -b && vite build`)

## Wording suggestions from a local model

In the achievement drawer, "Sugerir redacción (modelo local)" sends the action text, metric and impact summary to `POST /api/assist/achievement-wording`. The backend (`backend/app/services/achievement_assist.py`) asks a local Ollama model for one clearer bullet and returns it next to the original. The base URL must be loopback, so the text never leaves the machine. An answer with a number that is not in the input is discarded. Nothing is saved by the suggestion: "Usar sugerencia" only fills the action text field, and the owner still presses Guardar.

## Not covered by this repository

- Generating styled PDF or LaTeX CVs from the exported profile JSON (owned by `cv-generator`, triggered via `career-orchestrator`).
- `cv-generator` compiles every view in `views` into a CV except the slugs listed under `excluded_views` in `config/render_settings.yml` of that private repository (today `github`). A new view meant for another channel, such as a LinkedIn-only view, needs its slug added there.
- Collecting and scoring openings (owned by downstream `job-hunter` workflows consuming `skills_catalog` aliases).
- Matching a job description against the profile (owned by `cv-generator tailor`, see `docs/decisions/0008-job-description-matching-stays-in-cv-generator.md`).
