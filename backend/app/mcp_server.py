"""Read-only MCP server that exposes the career profile to AI agents over stdio.

Agents read the owner's real data instead of inventing it. No tool writes to the
database, publishes, or calls GitHub. Logs go to stderr because stdout carries
the protocol (docs/decisions/0006-mcp-server.md).
"""

from __future__ import annotations

import logging
import sys
from collections.abc import Callable
from contextlib import AbstractContextManager
from typing import Any

from mcp.server.mcpserver import MCPServer
from sqlmodel import Session, select

from app.db import engine
from app.models import Profile
from app.services.diff_engine import compute_diff_against_latest
from app.services.exporter import compile_profile_contract, compute_quality_warnings

SessionFactory = Callable[[], AbstractContextManager[Session]]


class NoProfileError(RuntimeError):
    """Raised when the database has no profile yet, so nothing is written to create one."""


def _compile(session: Session):
    if session.exec(select(Profile)).first() is None:
        raise NoProfileError("No profile data yet. Create the profile in the career-hub app first.")
    return compile_profile_contract(session)


def list_views(session: Session) -> list[dict[str, Any]]:
    """Return the target views with their slug, name and default flag."""
    contract = _compile(session).contract
    return [
        {
            "slug": view.slug,
            "display_name": view.display_name,
            "is_default": view.is_default,
            "cv_template": view.cv_template,
            "custom_headline": view.custom_headline,
        }
        for view in sorted(contract.views.values(), key=lambda v: v.slug)
    ]


def get_profile(session: Session) -> dict[str, Any]:
    """Return the compiled ProfileContractV1 as a JSON-compatible dict."""
    return _compile(session).contract.model_dump(mode="json")


def get_quality_warnings(session: Session, view_slug: str | None = None) -> list[dict[str, Any]]:
    """Return the quality warnings for the profile, optionally for one view."""
    contract = _compile(session).contract
    warnings = compute_quality_warnings(contract, view_slug=view_slug)
    return [warning.model_dump(mode="json") for warning in warnings]


def get_linkedin_diff(session: Session) -> dict[str, Any]:
    """Return the diff against the latest snapshot. Nothing is saved."""
    bundle = _compile(session)
    return compute_diff_against_latest(session, bundle).model_dump(mode="json")


def create_server(session_factory: SessionFactory | None = None) -> MCPServer:
    """Build the MCP server. Each tool call opens its own session from the factory."""
    factory: SessionFactory = session_factory or (lambda: Session(engine))
    server = MCPServer("career-hub")

    @server.tool(name="list_views", description="List the CV target views (slug, name, default).")
    def _list_views() -> list[dict[str, Any]]:
        with factory() as session:
            return list_views(session)

    @server.tool(
        name="get_profile",
        description="Get the compiled career profile (ProfileContractV1) as JSON, views included.",
    )
    def _get_profile() -> dict[str, Any]:
        with factory() as session:
            return get_profile(session)

    @server.tool(
        name="get_quality_warnings",
        description="List content quality warnings. Optional view_slug limits them to one view.",
    )
    def _get_quality_warnings(view_slug: str | None = None) -> list[dict[str, Any]]:
        with factory() as session:
            return get_quality_warnings(session, view_slug)

    @server.tool(
        name="get_linkedin_diff",
        description="Get the diff and LinkedIn blocks against the latest snapshot. Writes nothing.",
    )
    def _get_linkedin_diff() -> dict[str, Any]:
        with factory() as session:
            return get_linkedin_diff(session)

    return server


def main() -> None:
    logging.basicConfig(stream=sys.stderr, level=logging.INFO)
    create_server().run(transport="stdio")


if __name__ == "__main__":
    main()
