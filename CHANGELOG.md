# Changelog

All notable changes to `career-hub` are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- Ofertas shows each active filter as a chip that one press removes, and the confirmation names the opening and its new status.
- Ofertas, Perfil and Vistas show the shape of the list while they load.
- Automated collection of public LinkedIn openings is no longer a non-goal. Bypassing a login still is (`docs/decisions/0017-allow-linkedin-openings.md`).
- Render publishes each commit of `main` when its GitHub checks pass, and those checks now run the lint, the tests and the build (`docs/decisions/0016-automatic-deploy.md`).
- Vistas shows one view at a time as a short list of sections that says what the CV has. A section opens to change it, achievements sit under their job, and the order buttons and the save bar appear only when needed.
- In Vistas a view without a selection shows the whole active profile as marked, and removing one item keeps the rest. Removing a job also removes its achievements, because the CV shows a job when any of its achievements is marked.
- Perfil and Vistas list accreditations and Microsoft Applied Skills apart from certifications.
- CV generados reads the CVs from the private cv-generator repository through the backend, so only the signed-in owner sees them. Needs `CV_READ_TOKEN` (`docs/decisions/0015-private-cvs.md`).
- A CV view without a selection means the whole active profile in Vista previa, JSON Resume and the quality warnings, as in cv-generator (`docs/decisions/0013-full-profile-and-cv-styles.md`).
- CV generados shows the full profile first, then one CV for each role, each with a style selector.
- Perfil shows its six sections in one row of tabs, one at a time. Achievements use the full width, with their actions below.
- Every screen and section has its own address, so reload, bookmarks and the Back button work. Leaving a changed form this way asks first.
- The app uses Spanish names throughout: Sync is now Publicar, and the themes are Claro, Papel and Oscuro.

### Added
- Perfil has spoken languages with a level. They appear in Vista previa, `profile.json` and JSON Resume (`docs/decisions/0014-profile-languages.md`). Needs `make migrate`.
- Vista previa has a CV generados tab with the CVs that cv-generator published: first page, page count, ATS result, PDF and LaTeX. It says when they are older than the last publication (`docs/decisions/0012-show-generated-cvs.md`).
- Deleting asks first and says what else goes with it. Closing a changed form, leaving a CV view with an unsaved selection or closing the page also asks.
- Perfil, Vistas, Vista Previa and Sync show a load error with a retry button. Perfil no longer looks empty when the server fails.
- Period dates accept only `YYYY`, `YYYY-MM` or `YYYY-MM-DD` in the experience, education and certification forms, and the API answers 422 to any other text. A stored date with another format stays as it is until its record is edited.
- Dialogs keep the keyboard focus inside and cover the whole page, notices stay in sight, and the text contrast, titles and pressed states that failed the review are fixed.
- Optional "Sugerir redacción (modelo local)" button in the achievement drawer. A local Ollama model proposes clearer wording, answers that add numbers are discarded, and nothing is saved until the owner uses the suggestion and presses Guardar (`docs/decisions/0007-local-model-suggestions.md`).
- Adopted `SVN11X/standards` repository layout, `.standard.yml`, generated `AGENTS.md`/`CLAUDE.md`, `DESIGN.md`, `docs/goals.md`, `docs/how-it-works.md`, `docs/glossary.md`, and `docs/decisions/0001-performance-budget.md`.
- Quality warnings for the Vista Previa panel: LinkedIn length limits for headline, About, role title and experience description, achievements without a metric or with a weak opening verb, and active certifications past their expiry date.
- Applied `SVN11X/standards` web design tokens with light and dark theme support (`prefers-color-scheme` plus explicit toggle), WCAG 2.2 AA contrast, 44 px primary interactive targets, and `prefers-reduced-motion` support.
- Added an Importar screen that compares the owner's LinkedIn data export with career-hub and creates only the new items the owner selects. Existing records are never changed.
- Frontend tests run with the built-in Node test runner (`npm --prefix frontend test`, also part of `make test`), with no new dependency.
- A view or the master profile can be downloaded as JSON Resume 1.0.0 from the preview (`GET /api/sync/json-resume`). `profile.json`, its hash and the GitHub publish are unchanged.
- The bio drawer checks every link before saving. A link that is not a full http or https address stops the save, gets a message under its field, and receives focus, and "Más perfiles" opens when the field is inside it.
- Achievements carry an optional date (`achieved_on`, `YYYY-MM` or `YYYY-MM-DD`). The contract stays at `1.0.0` and omits the field when it is empty, so existing hashes do not change. A date-only change creates no LinkedIn block. The Experiences tab has a "Registrar logro" button that opens a new achievement for the current experience with the current month prefilled. Run `make migrate` once after updating.

### Added
- Profile link fields for Microsoft Learn, Kaggle, Hugging Face, ORCID and Google Scholar, under a collapsible "Más perfiles (opcional)" group in the bio drawer. The keys are shared with career-orchestrator and cv-generator (`docs/decisions/0002-profile-link-keys.md`).
- career-hub can run on the internet and be installed on the phone, with a Google login for one account, the profile in PostgreSQL and reading without signal (`docs/cloud-setup.md`, `docs/decisions/0011-hosted-app-and-phone.md`).
- An Ofertas screen with the openings of job-hunter: the best ones for today, a search with filters, the technologies most asked for and the follow up of applications. It needs `JOB_HUNTER_DATABASE_URL` in `.env` (`docs/decisions/0010-openings-from-job-hunter.md`).
- Read-only MCP server (`python -m app.mcp_server`, stdio) that lets AI agents read the profile, views, quality warnings and the LinkedIn diff (`docs/decisions/0006-mcp-server.md`).

### Changed
- The LinkedIn import comparison ignores line breaks, spacing and bullet marks. LinkedIn's export drops every line break from the summary and descriptions, so text with paragraphs no longer shows as different when the words match.
- Every form label in the profile editor and the view builder is now tied to its field with `htmlFor` and `id`, so screen readers announce the field name.
- The backend is formatted with `ruff format` (formatting only, the syntax trees are identical), and `make lint` now runs `ruff format --check`.
- The bio drawer keeps link keys it does not show, so saving never drops a stored link. Link pills and the CV preview show readable names instead of raw keys, and every link field has an associated label.
- Ofertas no longer shows a LinkedIn or Indeed opening as possibly closed after 2 days, because job-hunter sees each one only once. It does after 21 days.
- `linkedin_sync.md` no longer uses em dashes. An achievement joins its action and impact with a period, a project reads `Name: tagline`, and certifications and education use commas.
- The quality warning for an invalid profile link names the URL and no longer shows the internal link key.

## [1.0.0] - 2026-12-20

### Added
- FastAPI + SQLModel + SQLite + Alembic backend with 11 relational tables, cascade deletes, deterministic `ProfileContractV1` exporter, diff engine (`linkedin_sync.md`), and atomic GitHub Git Data API + Dry-Run publisher.
- Idempotent seed script and 15 `pytest` unit/integration tests.
- React 18 + Vite + strict TypeScript + Tailwind CSS + TanStack Query frontend with `ProfileEditor`, `ViewBuilder`, `PreviewPane`, and `SyncCenter`.
