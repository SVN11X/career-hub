from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import Settings, get_settings
from app.services.job_hunter_db import JobHunterError, read_openings, save_status
from app.services.openings import Opening, OpeningStatus, build_opening

router = APIRouter(prefix="/api/openings", tags=["openings"])


class OpeningsResponse(BaseModel):
    configured: bool
    last_hunt_at: datetime | None = None
    openings: list[Opening] = []


class StatusUpdate(BaseModel):
    status: OpeningStatus


def _database_url(settings: Settings) -> str:
    secret = settings.job_hunter_database_url
    return secret.get_secret_value().strip() if secret else ""


@router.get("", response_model=OpeningsResponse)
def list_openings(settings: Settings = Depends(get_settings)) -> OpeningsResponse:
    """List the openings job-hunter collected, with their real age."""
    url = _database_url(settings)
    if not url:
        return OpeningsResponse(configured=False)
    try:
        last_hunt_at, rows = read_openings(url)
    except JobHunterError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    now = datetime.now(UTC)
    return OpeningsResponse(
        configured=True,
        last_hunt_at=last_hunt_at,
        openings=[build_opening(row, last_hunt_at, now) for row in rows],
    )


@router.put("/{opening_id}/status", status_code=204)
def update_status(
    opening_id: str, payload: StatusUpdate, settings: Settings = Depends(get_settings)
) -> None:
    """Record what the owner decided about one opening."""
    url = _database_url(settings)
    if not url:
        raise HTTPException(status_code=409, detail="Falta JOB_HUNTER_DATABASE_URL en .env.")
    try:
        save_status(url, opening_id, payload.status, datetime.now(UTC))
    except JobHunterError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
