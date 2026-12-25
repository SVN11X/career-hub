# 0011. A hosted app, installable on the phone

- Status: accepted. 0016 supersedes who publishes each version.
- Date: 2026-12-24
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-24 ("sigue con el plan B")

## Context

The owner wants career-hub on the phone with current data. The app ran only on the computer, without login, with the profile in local SQLite. The computer sleeps after 45 minutes, so it cannot be the server for the phone.

## Decision

- The profile can live in PostgreSQL on Neon. The computer and the phone use the same database, so there are no copies to synchronize. SQLite still works, for tests and for whoever prefers it.
- The phone app is the same web app, installable (PWA). On a phone it opens on Ofertas and has its navigation at the bottom.
- With `HOSTED=true` every API route needs a session, and only `ALLOWED_EMAIL` gets one, through Google. The app does not start if a login setting is missing.
- A hand-written service worker keeps the last loaded data for reading without signal. Without signal nothing can be saved, and nothing is saved later. Signing out removes that data.
- `PyJWT` becomes a direct dependency. It was already installed through `mcp`. It checks the signature of Google and signs the sessions.
- The container runs on the free plan of Render, in Ohio like the database. The owner publishes each version. See `docs/cloud-setup.md`.

## Alternatives considered

- The computer as the server, through a private network. This is the simplest option, but it fails when the computer sleeps.
- A native app. It needs a second codebase and a store for the same screens.
- Copies on each device that synchronize. Two edits of the same record would need rules to merge them.
- Cloud Run. It wakes up faster, but it needs a billing account and the owner has none.
- Identity-Aware Proxy of Google Cloud instead of a login in the app. Less code, but tied to one host, and it cannot be tested before deploying.

## Consequences

The career history leaves the computer and depends on Neon, Google and the host. If two devices edit the same record at once, the last one wins. The wording suggestions of decision 0007 and the local export stay on the computer. The free plan takes about a minute to wake up after 15 minutes without use. The app now needs internet on the computer too when the database is on Neon. To go back, copy the cloud database with `scripts/copy_database.py backup` and point `DATABASE_URL` to that file.
