from __future__ import annotations

import asyncio
import json
from contextlib import contextmanager

import pytest
from mcp.client import Client
from sqlmodel import Session, select

from app.mcp_server import (
    NoProfileError,
    create_server,
    get_linkedin_diff,
    get_profile,
    get_quality_warnings,
    list_views,
)
from app.models import Profile, PublishSnapshot
from scripts.seed import seed_database

EXPECTED_TOOLS = {"list_views", "get_profile", "get_quality_warnings", "get_linkedin_diff"}


def test_list_views_returns_seeded_views(db_session: Session) -> None:
    seed_database(db_session)
    views = list_views(db_session)
    assert views
    assert [v["slug"] for v in views] == sorted(v["slug"] for v in views)
    assert set(views[0]) == {"slug", "display_name", "is_default", "cv_template", "custom_headline"}


def test_get_profile_returns_contract(db_session: Session) -> None:
    seed_database(db_session)
    profile = get_profile(db_session)
    assert profile["identity"]["full_name"]
    assert "views" in profile
    json.dumps(profile)


def test_get_quality_warnings_returns_dicts(db_session: Session) -> None:
    seed_database(db_session)
    warnings = get_quality_warnings(db_session)
    assert isinstance(warnings, list)
    for warning in warnings:
        assert {"code", "severity", "section", "message"} <= set(warning)


def test_get_linkedin_diff_writes_nothing(db_session: Session) -> None:
    seed_database(db_session)
    diff = get_linkedin_diff(db_session)
    assert diff["has_changes"] is True
    assert db_session.exec(select(PublishSnapshot)).first() is None


def test_empty_database_is_not_written(db_session: Session) -> None:
    with pytest.raises(NoProfileError):
        get_profile(db_session)
    assert db_session.exec(select(Profile)).first() is None


def test_server_lists_exactly_the_read_only_tools_and_answers_a_call(
    db_session: Session,
) -> None:
    seed_database(db_session)

    @contextmanager
    def factory():
        yield db_session

    async def run() -> tuple[set[str], object]:
        async with Client(create_server(factory)) as client:
            tools = await client.list_tools()
            result = await client.call_tool("list_views", {})
            return {tool.name for tool in tools.tools}, result

    names, result = asyncio.run(run())
    assert names == EXPECTED_TOOLS
    assert not result.is_error
