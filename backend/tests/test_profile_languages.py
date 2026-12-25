from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlmodel import Session

from app.config import get_settings
from app.services.exporter import compile_profile_contract
from app.services.json_resume import build_json_resume

LANGUAGES = [{"name": "Español", "level": "native"}, {"name": "Inglés", "level": "B1"}]


def test_languages_are_saved_and_exported_in_order(
    api_client: TestClient, db_session: Session
) -> None:
    before = compile_profile_contract(db_session)
    assert "languages" not in before.payload_dict["identity"]

    saved = api_client.put("/api/profile", json={"full_name": "Ada", "languages": LANGUAGES})
    assert saved.json()["languages"] == LANGUAGES

    db_session.expire_all()
    after = compile_profile_contract(db_session)
    assert after.payload_dict["identity"]["languages"] == LANGUAGES
    assert after.payload_hash != before.payload_hash
    assert build_json_resume(after.contract)["languages"] == [
        {"language": "Español", "fluency": "Native"},
        {"language": "Inglés", "fluency": "B1"},
    ]


def test_an_app_that_does_not_send_languages_keeps_them(api_client: TestClient) -> None:
    api_client.put("/api/profile", json={"languages": LANGUAGES})
    assert (
        api_client.put("/api/profile", json={"full_name": "Ada"}).json()["languages"] == LANGUAGES
    )
    assert api_client.put("/api/profile", json={"languages": []}).json()["languages"] == []


@pytest.mark.parametrize("item", [{"name": "", "level": "B1"}, {"name": "Inglés", "level": "ok"}])
def test_invalid_language_is_rejected(api_client: TestClient, item: dict[str, str]) -> None:
    assert api_client.put("/api/profile", json={"languages": [item]}).status_code == 422


def test_migration_adds_and_drops_languages(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    backend = Path(__file__).resolve().parents[1]
    db_url = f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    cfg = Config(str(backend / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend / "migrations"))

    def columns() -> set[str]:
        return {c["name"] for c in inspect(create_engine(db_url)).get_columns("profiles")}

    try:
        command.upgrade(cfg, "0004_profile_languages")
        assert "languages_json" in columns()
        command.downgrade(cfg, "0003_certification_cost")
        assert "languages_json" not in columns()
    finally:
        get_settings.cache_clear()
