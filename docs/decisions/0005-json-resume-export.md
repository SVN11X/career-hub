# 0005. JSON Resume export

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude Sonnet item-worker agent
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

The owner approved the work in the Claude Code session of 2026-12-21, item 5 of the improvement list. Other resume tools (Reactive Resume, OpenResume, theme packs and MCP servers) read JSON Resume 1.0.0. `career-hub` only writes its own `ProfileContractV1`. PDF rendering is a non-goal here.

## Decision

Add `GET /api/sync/json-resume` with an optional `view_slug`. A pure function in `backend/app/services/json_resume.py` maps the contract to JSON Resume. It is an extra download only. `profile.json`, its hash and the GitHub publish do not change.

- A view applies its custom headline, custom summary, selection and order, like the preview does. The backend had no shared filter, so the function repeats the preview's rule.
- Skills are one entry per skill, with `level` from proficiency (1 to 5 as Beginner to Expert) and aliases as keywords. This keeps proficiency, which a per-category entry would lose.
- Highlights reuse the LinkedIn bullet text from `diff_engine.py`.
- Empty values are left out. Output uses insertion order and fixed indentation, so equal input gives equal bytes.
- Certificate `date` must be a full date in the schema, so a month like 2023-11 becomes 2023-11-01. Other dates keep YYYY-MM, which the schema accepts.
- The contract has one location string, so it goes in `basics.location.address`.
- No new dependency. The schema was checked once with `uvx check-jsonschema`, outside the repository.

## Alternatives considered

- One skill entry per category with keywords: shorter, but loses proficiency.
- Writing the file into the GitHub publish: rejected, the publish must stay exactly as it is.

## Consequences

Users can feed other tools without retyping data. If JSON Resume 1.0.0 changes, the mapping needs an update. To undo, remove the endpoint, the service and the button.
