# 0010. Show the openings of job-hunter

- Status: accepted
- Date: 2026-12-24
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-24, who also asked to remove the two rules named below

## Context

job-hunter collects and scores openings every day and keeps them in PostgreSQL on Neon, a hosted service. The owner wants to search them, see what to apply to first and learn which technologies are asked for. Two rules prevented it: hosted cloud databases were a non-goal in `docs/goals.md`, and decision 0008 said that career-hub never depends on downstream repositories.

## Decision

Both rules are removed. `docs/goals.md` no longer lists hosted cloud databases as a non-goal. The dependency rule in 0008 no longer applies. The rest of 0008 stands: matching stays in cv-generator, and scoring stays in job-hunter.

- An Ofertas screen reads the job-hunter database through the backend. The address is `JOB_HUNTER_DATABASE_URL` in `.env`.
- career-hub writes only the status of an opening. It takes the same lock and updates the same `updated_at` as job-hunter, so two writers cannot undo each other.
- The profile stays in local SQLite. Without the address or a connection, only this screen stops working.
- `psycopg` 3 with its binary build is a new dependency. job-hunter uses the same one.
- The age of an opening counts from the earliest of its publication date and the first time job-hunter saw it, because Get on Board lets companies refresh the date.
- Age groups: up to 7 days apply first, up to 14 on time, up to 30 only with 75 points or more, and older ones are skipped unless the company renewed the date. These cuts are a judgment, not a measured rule.
- An opening that the last hunt had not seen for 2 days is shown as possibly closed.

## Alternatives considered

- Reading `data/jobs_ledger.json` of job-hunter. This is the simplest option, but the file stopped being updated when the openings moved to PostgreSQL.
- Copying the openings into SQLite. This adds a second copy to keep in sync, for few hundred rows at most.
- Building the screen in job-hunter. It has no interface, and career-hub already has one.

## Consequences

A change to the tables of job-hunter can break this screen. A hunt that runs while the owner changes a status stops with "Run it again", which is how job-hunter protects its data. To undo, remove the screen, `backend/app/api/openings.py`, its two services and `psycopg`. No migration is involved.
