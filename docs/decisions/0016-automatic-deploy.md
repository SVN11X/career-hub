# 0016. Publish the hosted app when the checks pass

- Status: accepted. Supersedes who publishes each version in 0011. The rest of 0011 stays.
- Date: 2026-12-25
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-25 ("Automatizar Render")

## Context

The owner had to press Manual Deploy in Render after every merge, so the app stayed behind `main`. GitHub checked the structure of the repository but did not run the tests.

## Decision

- Render publishes each commit of `main` when all its GitHub checks pass (`autoDeployTrigger: checksPass` in `scripts/render.yaml`).
- `.github/workflows/ci.yml` runs the lint, the tests and the build. The backend tests also run against PostgreSQL, the database of the hosted app.

## Alternatives considered

- Publish every commit without waiting. This is the simplest option, but a commit with a broken test would reach the app.
- Call a deploy address of Render from GitHub Actions. It needs a secret, and Render already reads the checks.
- Run the migrations when the container starts. It would change the cloud database without a backup first, so the owner still runs them.

## Consequences

- Merging a pull request is now what publishes it.
- A pull request with a migration needs `make migrate` before the merge, not after.
- A failed check, also an external link that does not answer, leaves the previous version running. Run the check again or use Manual Deploy.
- To undo it, set `autoDeployTrigger` to `"off"`.
