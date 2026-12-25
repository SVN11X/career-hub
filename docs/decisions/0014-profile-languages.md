# 0014. Spoken languages in the profile

- Status: accepted
- Date: 2026-12-25
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-25

## Context

No CV said which languages the owner speaks, and the profile had no place for them. The skill category `language` means programming languages.

## Decision

`identity.languages` is an optional ordered list. Each item has a name and a level, `native` or a CEFR level from `A1` to `C2`. The key is left out when the list is empty, so `schema_version` stays `1.0.0`. It is stored as JSON in `profiles.languages_json`, like the links. Every view shows all of them.

## Alternatives considered

- A skill named "Inglés B1". Rejected because it would appear among the technical skills.
- A table with its own selection for each view. Rejected because no role hides a language.

## Consequences

- career-orchestrator rejects unknown keys, so its copy of the contract must be merged before a profile with languages is published.
- The database needs migration `0004_profile_languages`.
