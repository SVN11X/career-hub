# Glossary

- **SSOT (Single Source of Truth):** The local SQLite database (`backend/data/career.db`) that holds the canonical career data from which all CV views, JSON exports, and LinkedIn updates are derived.
- **Ollama:** A program that runs language models on the owner's machine. career-hub calls it on a loopback address to suggest clearer achievement wording, so no career data goes to an outside service.
- **ProfileContractV1:** The strict Pydantic v2 export schema (`schema_version = "1.0.0"`) written to `data/profile.json`.
- **JSON Resume:** An open resume format (version 1.0.0) that other resume tools and themes read. `career-hub` can export the profile or one view in it. It is an extra file and never part of the GitHub publish.
- **Target View (`target_views`):** A named CV variant identified by a unique `slug` (for example `default` or `it-ot-ai`) with optional headline/summary overrides and an ordered list of visible item IDs. Without any visible item it means the whole active profile.
- **MCP server:** A local, read-only program (`backend/app/mcp_server.py`) that speaks the Model Context Protocol over stdio, so an AI agent can read the profile, views, quality warnings and LinkedIn diff. It writes and publishes nothing.
- **View Selection (`view_selections`):** A mapping row linking a `TargetView` to a specific entity (`experience`, `achievement`, `project`, `education`, `certification`, or `skill`) with `sort_order` and `is_visible`.
- **ItemSkill (`item_skills`):** A polymorphic join linking an achievement, project, or certification to an entry in the `skills` catalog.
- **Language (idioma, `identity.languages`):** A spoken language and its level, `native` or a CEFR level from `A1` to `C2`. Programming languages are skills.
- **Achievement date (`achieved_on`):** Optional `YYYY-MM` or `YYYY-MM-DD` text on an achievement that says when it happened. It is in the contract only when set, and it never appears in LinkedIn blocks.
- **Publish Snapshot (`publish_snapshots`):** An immutable audit record storing the serialized JSON, its content SHA-256 hash (excluding `generated_at`), the generated `linkedin_sync.md`, the publish mode (`dry_run` or `github`), and any resulting GitHub commit SHA.
- **Dry-Run:** Local-only export mode that writes `backend/exports/data/profile.json` and `backend/exports/outputs/linkedin_sync.md` and records a snapshot without calling the GitHub API.
- **LinkedIn data export:** The zip of CSV files the account owner downloads from LinkedIn (Configuración, Privacidad de datos, Obtener una copia de tus datos). career-hub reads it in the Importar screen. It is not scraping.
- **Opening (oferta):** A job advert collected and scored by the job-hunter repository and stored in its PostgreSQL database. career-hub shows it in the Ofertas screen and can change only its status.
- **Freshness band:** How old an opening is, counted from the earliest date known, in four groups. priority is up to 7 days, normal up to 14, selective up to 30, and old is more than 30.
