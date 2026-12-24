"""Access to the PostgreSQL database that job-hunter owns. Only the status is ever written."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import Any

import psycopg
from psycopg.rows import DictRow, dict_row

CONNECT_TIMEOUT_SECONDS = 15


class JobHunterError(Exception):
    """A failure with a message for the owner. It never contains the address."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@contextmanager
def _connect(url: str) -> Iterator[psycopg.Connection[DictRow]]:
    try:
        with psycopg.connect(
            url,
            connect_timeout=CONNECT_TIMEOUT_SECONDS,
            # Neon shares connections between clients, which breaks prepared statements.
            prepare_threshold=None,
            row_factory=dict_row,
        ) as connection:
            yield connection
    except psycopg.errors.UndefinedTable:
        raise JobHunterError(
            502, "La base de datos no tiene ofertas todavía. Ejecuta job-hunter hunt una vez."
        ) from None
    except psycopg.ProgrammingError:
        # psycopg repeats a malformed address in its message, password included.
        raise JobHunterError(
            502, "La base de ofertas rechazó la consulta. Revisa JOB_HUNTER_DATABASE_URL en .env."
        ) from None
    except psycopg.Error:
        raise JobHunterError(
            503,
            "No pude conectar con la base de ofertas. Revisa tu conexión a internet y"
            " JOB_HUNTER_DATABASE_URL en .env.",
        ) from None


def read_openings(url: str) -> tuple[datetime | None, list[dict[str, Any]]]:
    """Return when the last hunt ran and every stored opening."""
    with _connect(url) as connection:
        connection.read_only = True
        state = connection.execute("SELECT last_hunt_at FROM ledger_state").fetchone()
        rows = connection.execute(
            "SELECT fingerprint, company, title, url, score, status, status_changed_at,"
            " is_active, first_seen_at, last_seen_at, job, match"
            " FROM openings ORDER BY score DESC, fingerprint"
        ).fetchall()
    return (state["last_hunt_at"] if state else None), rows


def save_status(url: str, opening_id: str, status: str, now: datetime) -> None:
    """Change the status of one opening, the same way job-hunter mark does."""
    with _connect(url) as connection:
        # job-hunter takes this lock and compares updated_at before it saves. Following the same
        # steps makes a hunt in progress stop instead of undoing the change.
        connection.execute("LOCK TABLE ledger_state IN EXCLUSIVE MODE")
        current = connection.execute(
            "SELECT status FROM openings WHERE fingerprint = %s", [opening_id]
        ).fetchone()
        if current is None:
            raise JobHunterError(404, "Esa oferta ya no está en la base de datos.")
        if current["status"] == status:
            return
        connection.execute(
            "UPDATE openings SET status = %s, status_changed_at = %s WHERE fingerprint = %s",
            [status, now, opening_id],
        )
        connection.execute("UPDATE ledger_state SET updated_at = %s", [now])
