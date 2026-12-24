# Goals

<!-- Transcribed from the owner's specification for career-hub. Edit freely as goals evolve. -->

## Vision

Provide a single private workspace, used from the computer and the phone, that stores all career history, achievements, skills, and role-specific CV views in one database and compiles them into a deterministic JSON contract (`ProfileContractV1`) and actionable LinkedIn diff blocks.

## Users

- Primary user: the repository owner (Sebastián Valderas Neculqueo), maintaining a master career profile and generating tailored CVs and LinkedIn updates.
- Downstream consumer: the `career-orchestrator` repository, which ingests `data/profile.json` and `outputs/linkedin_sync.md`.

## Objectives

1. Maintain one relational Single Source of Truth, in PostgreSQL shared by every device or in local SQLite (`backend/data/career.db`), with stable string IDs and full referential cascade cleanup.
2. Curate multiple role-targeted CV views (`default`, `it-ot-ai`, etc.) with custom headline/summary overrides and explicit item visibility and ordering.
3. Export a strict, versioned, deterministic JSON contract (`schema_version = "1.0.0"`) with reproducible SHA-256 hashing that ignores `generated_at`.
4. Detect real content changes against the latest `publish_snapshots` record and generate copy-ready `linkedin_sync.md` blocks only for modified sections.
5. Publish updates either locally via Dry-Run (`backend/exports/`) or atomically to GitHub via the Git Data API in a single commit.

## Non-goals

- Multi-tenant authentication or public user accounts.
- Automated scraping of LinkedIn or bypassing platform login flows.
- PDF rendering inside `career-hub` (handled downstream by `cv-generator`, triggered via `career-orchestrator`).

## Success criteria

- Re-compiling unchanged data produces identical JSON (excluding `generated_at`) and identical SHA-256 hashes.
- 100% of backend unit and integration tests (`pytest`), backend lint (`ruff`), frontend strict TypeScript build (`tsc -b && vite build`), and `standard.py check .` pass with zero errors.
- Editing an entity in the UI immediately reflects in Preview, Quality Warnings, and Sync Diff without manual restarts.

## Priorities

1. Data integrity and determinism (no silent data loss, no noisy Git diffs).
2. Clarity and usability (low cognitive load, WCAG 2.2 AA contrast, keyboard navigation, light and dark themes).
3. Privacy and availability (only the owner gets in, the phone shows the last data without signal, and Dry-Run works on the computer without GitHub credentials).

## Constraints

- Local SQLite database (`backend/data/career.db`) and `.env` secrets must never be committed to Git.
- Python 3.12+ isolated in `backend/.venv`; Node.js 20+ for `frontend/`.
- GitHub sync uses a Fine-Grained PAT scoped only to `career-orchestrator` with `Contents: Read and write`.
