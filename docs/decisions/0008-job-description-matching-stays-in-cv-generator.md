# 0008. Job description matching stays in cv-generator

- Status: accepted. The rule about downstream repositories was removed by 0010
- Date: 2026-12-21
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

Research on 2026-12-21 suggested a feature in career-hub. This feature compares pasted job descriptions with CV target views. It lists missing keywords using skills_catalog aliases. The idea was item 8 of the improvement list. cv-generator already has this capability. Its command `cv-generator tailor` takes profile.json and a job description. It ranks existing achievements, projects, and skills deterministically. It does not alter factual achievements. It writes match_report.md to dist/tailored/<job_slug>/. The report contains match percentage, matched skills, aliases, and missing gaps. It lists ranked achievements. This file is git-ignored. career-hub docs/how-it-works.md lists "Automated job scraping or matching" under "Not covered by this repository". Building a second matcher in career-hub would duplicate scoring rules. The two repositories could drift and give different answers for the same job. career-hub feeds the matcher with skills_catalog aliases, achievement skills, and priority_weight from ProfileContractV1.

## Decision

career-hub does not get a job description matcher. Matching stays in cv-generator (tailor). Improvements to matching go to cv-generator. career-hub improves the data the matcher reads. These inputs include aliases, skills on achievements, and priority weights.

## Alternatives considered

- A matcher in career-hub. This option was rejected because it duplicates cv-generator tailor.
- Calling cv-generator from career-hub. This option was rejected because career-hub never depends on downstream repositories. The flow goes from career-hub through career-orchestrator to cv-generator.

## Consequences

There is one matcher to maintain. To tailor a CV to a job, the owner runs `uv run cv-generator tailor` in cv-generator. To undo this decision, write a new record that supersedes this one.
