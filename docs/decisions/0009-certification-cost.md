# 0009. Certifications record whether they were paid or free

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude agent, from the owner's request to tell paid certifications from free ones
- Accepted by: owner, in the Claude Code session of 2026-12-21 (answers: reading A, the CV shows only paid ones, classification confirmed)

## Context

The owner wants the CV to list only certifications that cost money to earn, while LinkedIn keeps showing all of them. The data has no field for this.

## Decision

Add `cost` to certifications: `"paid"`, `"free"` or empty.

- "paid" means the credential requires a paid exam. Examples: Microsoft Certified DP-700, PL-300, PL-900, AI-901.
- "free" means no fee is required to earn it, regardless of vouchers. Examples: Microsoft Applied Skills, Cisco NetAcad Python Essentials, Databricks Academy accreditations.
- Empty means not classified yet. It is the default.

The contract stays at `schema_version` `"1.0.0"`. Like `achieved_on` in decision 0003, `cost` is left out of the JSON when empty, so `profile.json` and its SHA-256 hash stay identical for data without it. `CertificationV1` has the same text in `career-orchestrator`.

`cv-generator` hides only `"free"` certifications. Empty ones still show, so nothing disappears silently. The frontend preview applies the same rule. LinkedIn does not show cost, so the LinkedIn import leaves it empty and the diff engine ignores it when it builds diff items and LinkedIn blocks. The payload hash still changes, so the change is detected for publishing.

## Alternatives considered

- Bump the contract to `1.1.0`. This breaks `cv-generator`, which only accepts `1.0.0`.
- Hide every certification that is not "paid". Unclassified ones would vanish without notice.
- Always write `"cost": null`. This changes every existing hash for no new information.

## Consequences

Existing data and consumers keep working. The owner classifies certifications in the editor. To undo, run `alembic downgrade -1` and remove the field from the contract. Run `make migrate` once after merging.
