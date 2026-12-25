from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env files."""

    database_url: str = "sqlite:///data/career.db"
    exports_dir: str = "exports"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    github_token: str | None = None
    orchestrator_repo: str | None = None
    orchestrator_branch: str = "main"
    github_api_base: str = "https://api.github.com"
    # Private repository where cv-generator leaves the CVs. See app/services/cv_releases.py.
    cv_repo: str = "SVN11X/cv-generator"
    cv_read_token: SecretStr = SecretStr("")
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen3.5:4b"
    job_hunter_database_url: SecretStr | None = None

    # Set only on the server that is reachable from the internet. See app/auth.py.
    hosted: bool = False
    public_url: str = ""
    # Render sets this one by itself.
    render_external_url: str = ""
    google_client_id: str = ""
    google_client_secret: SecretStr = SecretStr("")
    allowed_email: str = ""
    session_secret: SecretStr = SecretStr("")

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def site_url(self) -> str:
        """Public address of the hosted app, without the last slash."""
        return (self.public_url or self.render_external_url).rstrip("/")

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite paths against backend/ and name the PostgreSQL driver."""
        for scheme in ("postgresql://", "postgres://"):
            if self.database_url.startswith(scheme):
                return "postgresql+psycopg://" + self.database_url[len(scheme) :]
        prefix = "sqlite:///"
        if not self.database_url.startswith(prefix):
            return self.database_url
        raw_path = self.database_url[len(prefix) :]
        if raw_path == ":memory:" or raw_path.startswith("file:"):
            return self.database_url
        path_obj = Path(raw_path)
        if not path_obj.is_absolute():
            path_obj = (BACKEND_DIR / path_obj).resolve()
        return f"sqlite:///{path_obj.as_posix()}"

    @property
    def resolved_exports_dir(self) -> Path:
        """Resolve exports directory relative to backend/ when not absolute."""
        path_obj = Path(self.exports_dir)
        if not path_obj.is_absolute():
            path_obj = (BACKEND_DIR / path_obj).resolve()
        return path_obj


@lru_cache
def get_settings() -> Settings:
    return Settings()
