from __future__ import annotations

from pathlib import PurePosixPath
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response

from app.config import Settings, get_settings
from app.services.cv_releases import CvReleaseError, read_file, read_manifest

router = APIRouter(prefix="/api/cvs", tags=["cvs"])

MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".tex": "text/plain; charset=utf-8",
}


@router.get("")
def list_cvs(settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    """List the CVs that cv-generator made after the last publication."""
    try:
        return read_manifest(settings)
    except CvReleaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get("/files/{asset_id}/{name}")
def get_cv_file(asset_id: int, name: str, settings: Settings = Depends(get_settings)) -> Response:
    """Return one CV file. The name only tells the browser what it is and how to save it."""
    media_type = MEDIA_TYPES.get(PurePosixPath(name).suffix)
    if media_type is None:
        raise HTTPException(status_code=404, detail="Ese archivo no es un CV.")
    try:
        content = read_file(settings, asset_id)
    except CvReleaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return Response(content, media_type=media_type, headers={"X-Content-Type-Options": "nosniff"})
