# 0003. Achievement dates keep contract version 1.0.0

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude agent, from the owner's approved improvement list (item 6)
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

A running log of wins needs a date on each achievement. The contract has no such field. `cv-generator` pins `schema_version` to `"1.0.0"` and ignores unknown fields on achievements, so a version bump would break it while an extra optional field is safe.

## Decision

Add `achieved_on` (`YYYY-MM` or `YYYY-MM-DD`, optional) to the achievement table, the API and `AchievementV1`. Keep `schema_version` at `"1.0.0"`. When the value is empty the field is left out of the serialized JSON, so `profile.json` and its SHA-256 hash stay identical for data without dates.

LinkedIn does not show achievement dates. The diff engine ignores `achieved_on` when it builds diff items and LinkedIn blocks. The payload hash still changes, so the change is detected for publishing.

Follow-up: when the contract next changes in a way that needs a version bump, move to `1.1.0` and make `achieved_on` part of the documented schema, together with `cv-generator`.

## Alternatives considered

- Bump to `1.1.0` now. This breaks `cv-generator`, which only accepts `1.0.0`.
- Always write `"achieved_on": null`. This changes every existing hash for no new information.

## Consequences

Existing data and downstream consumers keep working. A consumer that wants dates reads the field when present. To undo, run `alembic downgrade -1` and remove the field from the contract. Run `make migrate` once after merging.
