# 0017. Allow automated collection of LinkedIn openings

- Status: accepted
- Date: 2026-12-25
- Proposed by: owner
- Accepted by: owner, in the Claude Code session of 2026-12-25

## Context

The owner wants to collect public LinkedIn openings in Chile with an Apify Actor, a program that runs in the Apify cloud. `docs/goals.md` listed automated scraping of LinkedIn as a non-goal, which prevented it.

## Decision

- Automated scraping of LinkedIn is no longer a non-goal.
- Bypassing platform login flows stays a non-goal. No LinkedIn account, password or cookie is used.
- This record adds no code, dependency or service. Collecting and scoring openings stays in job-hunter (decision 0010).
- Decision 0004 stands. The profile import still reads only the export that the owner downloads. Its mention of scraping as a non-goal is superseded by this record.

## Alternatives considered

- Keep the non-goal and collect only in job-hunter. This is the simplest option and needs no change here, but the owner asked to remove the limit.

## Consequences

LinkedIn restricts automated collection in its terms, so a source can be blocked or stop working. To undo, restore the line in `docs/goals.md`.
