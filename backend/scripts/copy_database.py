"""Copy the whole career-hub database between the local SQLite file and PostgreSQL.

to-cloud: backend/data/career.db -> DATABASE_URL, which must be an empty PostgreSQL database.
backup:   DATABASE_URL -> a new file backend/data/career.cloud-<date>.db.

The source is only read. A target with data is refused, and every row is compared at the end.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, func, inspect, select, text
from sqlmodel import SQLModel

import app.models  # noqa: F401
from app.config import get_settings
from app.db import create_db_engine

LOCAL_FILE = BACKEND_DIR / "data" / "career.db"


class CopyError(RuntimeError):
    """The copy stopped and the target keeps no partial data."""


def copy_database(source_url: str, target_url: str) -> dict[str, int]:
    """Create the tables in the target, copy every row and return the rows per table."""
    source, target = create_db_engine(source_url), create_db_engine(target_url)
    tables = SQLModel.metadata.sorted_tables
    try:
        with source.connect() as reader:
            _require_current(reader)
            rows = {table.name: _rows(reader, table) for table in tables}
        with target.connect() as writer:
            present = set(inspect(writer).get_table_names())
            for table in tables:
                count = select(func.count()).select_from(table)
                if table.name in present and writer.scalar(count):
                    raise CopyError(f"the target already has data in {table.name}")
        _create_tables(target_url)
        with target.begin() as writer:
            for table in tables:
                if rows[table.name]:
                    writer.execute(table.insert(), rows[table.name])
            for table in tables:
                if _rows(writer, table) != rows[table.name]:
                    raise CopyError(f"{table.name} differs after the copy, so nothing was saved")
        return {name: len(values) for name, values in rows.items()}
    finally:
        source.dispose()
        target.dispose()


def _rows(connection: Connection, table: Any) -> list[dict[str, Any]]:
    # Sorted here because each database orders text in its own way.
    found = [dict(row) for row in connection.execute(select(table)).mappings()]
    return sorted(found, key=lambda row: row["id"])


def _alembic_config() -> Config:
    config = Config()
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    return config


def _require_current(connection: Connection) -> None:
    head = ScriptDirectory.from_config(_alembic_config()).get_current_head()
    if not inspect(connection).has_table("alembic_version"):
        raise CopyError("the source is not a career-hub database")
    version = connection.scalar(text("SELECT version_num FROM alembic_version"))
    if version != head:
        raise CopyError(f"the source is at version {version}, expected {head}. Run make migrate")


def _create_tables(url: str) -> None:
    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    get_settings.cache_clear()
    try:
        command.upgrade(_alembic_config(), "head")
    finally:
        if previous is None:
            del os.environ["DATABASE_URL"]
        else:
            os.environ["DATABASE_URL"] = previous
        get_settings.cache_clear()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("direction", choices=["to-cloud", "backup"])
    direction = parser.parse_args().direction
    cloud = get_settings().resolved_database_url
    if not cloud.startswith("postgresql"):
        print("DATABASE_URL in .env must be the PostgreSQL address.", file=sys.stderr)
        return 2
    if direction == "to-cloud":
        if not LOCAL_FILE.is_file():
            print(f"{LOCAL_FILE} does not exist.", file=sys.stderr)
            return 2
        source, target, name = f"sqlite:///{LOCAL_FILE.as_posix()}", cloud, "PostgreSQL"
    else:
        file = LOCAL_FILE.with_name(f"career.cloud-{datetime.now():%Y-%m-%d-%H%M%S}.db")
        source, target, name = cloud, f"sqlite:///{file.as_posix()}", str(file)
    try:
        copied = copy_database(source, target)
    except CopyError as exc:
        print(f"Not copied: {exc}.", file=sys.stderr)
        return 1
    for table, amount in copied.items():
        print(f"{table}: {amount}")
    print(f"Copied and compared {sum(copied.values())} rows to {name}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
