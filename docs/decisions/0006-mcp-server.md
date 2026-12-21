# 0006. Read-only MCP server

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude Code, as item 7 of the improvement list approved by the owner on 2026-12-21
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

AI agents such as Claude Code invent career details when they cannot read the real ones. MCP (Model Context Protocol) is how agents call local tools. JSON Resume and Reactive Resume both ship MCP servers. career-hub already compiles the profile into `ProfileContractV1` and a LinkedIn diff, so an agent can read them directly.

## Decision

- Add `backend/app/mcp_server.py`, started with `uv run --directory backend python -m app.mcp_server`.
- Use the official Python SDK, package `mcp`, version 2.4.0 (lower bound `>=2.4.0`). License: MIT, checked in the package metadata.
- Transitive packages added to `uv.lock`: attrs, cffi, cryptography, httpcore2, httpx2, httpx2-jsfetch, jsonschema, jsonschema-specifications, mcp-types, pycparser, pyjwt, python-multipart, pywin32 (Windows only), referencing, rpds-py, sse-starlette, truststore.
- Read-only and stdio only. There is no network port. The tools are `list_views`, `get_profile`, `get_quality_warnings` and `get_linkedin_diff`. None writes, publishes or calls GitHub. When the database has no profile, the tools report it instead of creating an empty one, because the exporter would write one.
- `get_profile` returns the whole contract. The backend does not filter the contract by view (`GET /api/sync/preview` only uses `view_slug` for warnings), so the views are inside `views`.
- Logs go to stderr. The backend rule says services log to stdout, but on stdio transport stdout carries the protocol messages, and any log line there would corrupt them. This server is a local tool run by an agent, not a service.

## Alternatives considered

- No server, agents read the exported JSON file. It is stale until the next publish and has no quality warnings or diff.
- Write tools. Rejected: an agent that edits or publishes career data conflicts with the data integrity priority.
- HTTP transport. Rejected: it opens a port and needs authentication, which is a non-goal.

## Consequences

Agents can ground their answers in real data. The backend gains a dependency tree of about 17 packages and `mcp` 2 is a new major version, so the SDK API may change on upgrade. To undo, delete `mcp_server.py`, its test and the dependency.
