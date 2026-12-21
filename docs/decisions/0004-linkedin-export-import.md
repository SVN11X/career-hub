# 0004. Import and compare the LinkedIn data export

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude Sonnet item-worker agent, from the owner's approved improvement list (item 4)
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

The owner keeps career data in career-hub and in LinkedIn, and cannot see where LinkedIn is outdated or what exists only there. LinkedIn lets the account owner download a copy of their data as a zip of CSV files. Reading that file is not scraping, which stays a non-goal. Similar tools such as Reactive Resume import the same export.

## Decision

- Add `POST /api/import/linkedin/preview` and `POST /api/import/linkedin/apply` and an Importar screen.
- Never overwrite. Apply only creates the new items the owner selected. It never updates or deletes an existing record, so no silent data loss.
- Send files as JSON with base64 content instead of multipart. FastAPI needs the `python-multipart` package for multipart, and a new dependency needs its own decision.
- Read only `Profile.csv`, `Positions.csv`, `Education.csv`, `Certifications.csv` and `Skills.csv`. They map to data career-hub stores. Other files in the zip (messages, connections, contacts) hold other people's data and are ignored without being parsed.
- Refuse uploads above 10 MB in total or 5 MB per file inside a zip, with a Spanish message.
- Never invent a month. A date with only a year is stored as YYYY, because the API accepts any date of 4 or more characters. A date that cannot be parsed, or a missing required date, makes the item not importable, with the reason shown.
- Match experiences by company, title and start month, education by institution and degree, certifications by name and issuer, and skills by name or alias, all ignoring case and accents.
- Header names come from an open-source parser and are not confirmed against a real export. Headers match ignoring case and spacing, and the header row is searched instead of assumed.

## Alternatives considered

- Multipart upload. Simpler for the browser, but adds a dependency.
- Update matched records from LinkedIn. Faster, but risks losing curated text, so it was rejected.
- Scrape LinkedIn. A non-goal.

## Consequences

The owner sees differences before anything changes, and the description career-hub generates for LinkedIn is compared with the real one. Matched records still need manual edits in the editor. To undo, remove the feature files and the router line in `backend/app/main.py`. Created records are ordinary records and can be deleted in the editor.
