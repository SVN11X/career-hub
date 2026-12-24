from __future__ import annotations

from collections.abc import Generator
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, event
from sqlmodel import Session, SQLModel, create_engine

from app.config import get_settings


def _ensure_sqlite_parent_dir(database_url: str) -> None:
    prefix = "sqlite:///"
    if not database_url.startswith(prefix):
        return
    raw_path = database_url[len(prefix) :]
    if raw_path == ":memory:" or raw_path.startswith("file:"):
        return
    Path(raw_path).parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(database_url: str | None = None) -> Engine:
    """Create the engine for the local SQLite file or for PostgreSQL."""
    url = database_url or get_settings().resolved_database_url
    _ensure_sqlite_parent_dir(url)
    is_sqlite = url.startswith("sqlite:")
    if not is_sqlite:
        return create_engine(
            url,
            # Neon shares connections between clients, which breaks prepared statements.
            connect_args={"prepare_threshold": None, "connect_timeout": 15},
            # Neon closes idle connections when it suspends the database.
            pool_pre_ping=True,
            pool_size=2,
        )
    connect_args: dict[str, Any] = {"check_same_thread": False}
    engine = create_engine(url, echo=False, connect_args=connect_args)

    is_memory = ":memory:" in url

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        if not is_memory:
            cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.close()

    return engine


engine = create_db_engine()


def init_db(target_engine: Engine | None = None) -> None:
    """Create all tables directly (primarily for isolated test databases)."""
    # Ensure all SQLModel table metadata is imported before create_all.
    import app.models  # noqa: F401

    SQLModel.metadata.create_all(target_engine or engine)


def get_session() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transactional SQLModel Session."""
    with Session(engine) as session:
        yield session
