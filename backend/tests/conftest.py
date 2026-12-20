from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.config import Settings, get_settings
from app.db import create_db_engine, get_session, init_db
from app.main import create_app


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "test_career.db"
    exports_dir = tmp_path / "exports"
    return Settings(
        database_url=f"sqlite:///{db_file.as_posix()}",
        exports_dir=str(exports_dir),
        github_token=None,
        orchestrator_repo=None,
        orchestrator_branch="main",
    )


@pytest.fixture
def db_session(test_settings: Settings) -> Generator[Session, None, None]:
    test_engine = create_db_engine(test_settings.resolved_database_url)
    init_db(test_engine)
    with Session(test_engine) as session:
        yield session
    test_engine.dispose()


@pytest.fixture
def api_client(
    db_session: Session,
    test_settings: Settings,
) -> Generator[TestClient, None, None]:
    app = create_app()

    def _override_session() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_session] = _override_session
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as client:
        yield client
