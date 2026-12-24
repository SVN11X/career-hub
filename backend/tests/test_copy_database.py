from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlmodel import Session

from app.config import Settings
from app.db import create_db_engine
from app.models import Achievement, Experience, Profile, PublishSnapshot, Skill
from app.services.exporter import compile_profile_contract
from scripts.copy_database import CopyError, _create_tables, copy_database


@pytest.fixture
def source(tmp_path: Path) -> str:
    url = f"sqlite:///{(tmp_path / 'source.db').as_posix()}"
    _create_tables(url)
    engine = create_db_engine(url)
    with Session(engine) as session:
        session.add(Profile(full_name="Ñandú Pérez", summary="Línea 1\nLínea 2"))
        session.commit()
        session.add(
            Experience(
                id="Exp-b",
                profile_id="primary",
                company="Acme",
                role_title="Data Engineer",
                start_date="2024-01",
                is_current=True,
            )
        )
        session.add(
            Achievement(id="a", parent_type="experience", parent_id="Exp-b", action_text="Bajé 58%")
        )
        session.add(Skill(id="s-2", name="SQL"))
        session.add(Skill(id="S-1", name="Python"))
        session.add(PublishSnapshot(payload_hash="h", payload_json="{}"))
        session.commit()
    engine.dispose()
    return url


def _hash(url: str) -> str:
    engine = create_db_engine(url)
    with Session(engine) as session:
        result = compile_profile_contract(session).payload_hash
    engine.dispose()
    return result


def test_copy_keeps_every_row_and_refuses_a_second_time(source: str, tmp_path: Path) -> None:
    target = f"sqlite:///{(tmp_path / 'target.db').as_posix()}"
    copied = copy_database(source, target)
    assert (copied["profiles"], copied["skills"], copied["publish_snapshots"]) == (1, 2, 1)
    assert _hash(target) == _hash(source)
    with pytest.raises(CopyError, match="already has data"):
        copy_database(source, target)


def test_source_must_be_a_current_database(source: str, tmp_path: Path) -> None:
    engine = create_db_engine(source)
    with engine.begin() as connection:
        connection.execute(text("UPDATE alembic_version SET version_num = '0001_initial_schema'"))
    engine.dispose()
    with pytest.raises(CopyError, match="make migrate"):
        copy_database(source, f"sqlite:///{(tmp_path / 'target.db').as_posix()}")


def test_postgresql_address_names_the_driver() -> None:
    for scheme in ("postgresql", "postgres"):
        settings = Settings(database_url=f"{scheme}://u:p@host/db")
        assert settings.resolved_database_url == "postgresql+psycopg://u:p@host/db"


def test_round_trip_through_postgresql(source: str, tmp_path: Path) -> None:
    address = os.getenv("TEST_DATABASE_URL")
    if not address:
        pytest.skip("TEST_DATABASE_URL is not set")
    cloud = Settings(database_url=address).resolved_database_url
    engine = create_db_engine(cloud)
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    engine.dispose()
    copy_database(source, cloud)
    assert _hash(cloud) == _hash(source)
    engine = create_db_engine(cloud)
    with Session(engine) as session:
        # A server in another time zone must not shift the stored time.
        session.execute(text("SET TIME ZONE -3"))
        moment = datetime(2026, 12, 24, 12, tzinfo=UTC)
        session.add(
            PublishSnapshot(id="tz", payload_hash="h", payload_json="{}", published_at=moment)
        )
        session.flush()
        session.expire_all()
        assert session.get(PublishSnapshot, "tz").published_at == moment
        session.rollback()
    engine.dispose()
    backup = f"sqlite:///{(tmp_path / 'backup.db').as_posix()}"
    copy_database(cloud, backup)
    assert _hash(backup) == _hash(source)
