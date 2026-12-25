# 0013. The full profile first, and several styles for each CV

- Status: accepted
- Date: 2026-12-24
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-24

## Context

The main CV was a Data & AI selection that left out every project and most skills. No PDF held the whole profile. Each view came out in one style, although the best style depends on where the owner applies.

## Decision

- A view without a selection means the whole active profile, also what is added later. cv-generator already read it that way. Now Vista previa, the JSON Resume export and the quality warnings do too. Archived projects and expired certifications stay out.
- The `default` view has no selection and is the full profile. Each role has its own view.
- CV generados shows the full profile first, then the roles. Each card has a style selector, which reads the optional `variants` list of the cv-generator manifest.

## Alternatives considered

- Selecting every item in `default`. Rejected because a new item would be left out until someone selects it.
- One view for each role and style. Rejected because the same selection would be repeated.

## Consequences

- Removing every item of a view makes it the whole profile. Vistas says so on screen.
- The uses shown for each style are general advice, not rules of any employer.
- Styles are chosen in `config/render_settings.yml` of cv-generator. Their Spanish names are in `frontend/src/content/generated-cvs.ts`.
