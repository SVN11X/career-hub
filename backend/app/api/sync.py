from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, col, select

from app.config import Settings, get_settings
from app.contracts.profile_v1 import ProfileContractV1
from app.db import get_session
from app.models import PublishSnapshot
from app.services.diff_engine import DiffResult, LinkedInBlock, compute_diff_against_latest
from app.services.exporter import (
    QualityWarning,
    compile_profile_contract,
    compute_quality_warnings,
)
from app.services.github_sync import (
    GitHubSyncError,
    NoChangesToPublishError,
    execute_publish,
)
from app.services.json_resume import build_json_resume, serialize_json_resume

router = APIRouter(prefix="/api/sync", tags=["sync"])


class SyncPreviewResponse(BaseModel):
    contract: ProfileContractV1
    payload_json: str
    payload_hash: str
    warnings: list[QualityWarning] = Field(default_factory=list)
    github_configured: bool
    orchestrator_repo: str | None = None
    orchestrator_branch: str


class LinkedInSyncResponse(BaseModel):
    has_changes: bool
    current_hash: str
    linkedin_sync_md: str
    linkedin_blocks: list[LinkedInBlock] = Field(default_factory=list)


class PublishRequest(BaseModel):
    mode: Literal["dry_run", "github"] = "dry_run"
    commit_message: str | None = None
    force: bool = False


class SnapshotSummary(BaseModel):
    id: str
    schema_version: str
    payload_hash: str
    github_commit_sha: str | None
    mode: str
    published_at: datetime


class SnapshotDetail(SnapshotSummary):
    payload_json: str
    diff_summary_md: str


class PublishResponse(BaseModel):
    snapshot: SnapshotSummary
    mode: Literal["dry_run", "github"]
    github_commit_sha: str | None = None
    exported_files: list[str] = Field(default_factory=list)
    diff: DiffResult


def _to_snapshot_summary(snap: PublishSnapshot) -> SnapshotSummary:
    return SnapshotSummary(
        id=snap.id,
        schema_version=snap.schema_version,
        payload_hash=snap.payload_hash,
        github_commit_sha=snap.github_commit_sha,
        mode=snap.mode,
        published_at=snap.published_at,
    )


@router.get("/preview", response_model=SyncPreviewResponse)
def preview_contract(
    view_slug: str | None = Query(default=None),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> SyncPreviewResponse:
    bundle = compile_profile_contract(session)
    warnings = compute_quality_warnings(bundle.contract, view_slug=view_slug)
    github_configured = bool(settings.github_token and settings.orchestrator_repo)
    return SyncPreviewResponse(
        contract=bundle.contract,
        payload_json=bundle.payload_json,
        payload_hash=bundle.payload_hash,
        warnings=warnings,
        github_configured=github_configured,
        orchestrator_repo=settings.orchestrator_repo,
        orchestrator_branch=settings.orchestrator_branch,
    )


@router.get("/json-resume")
def get_json_resume(
    view_slug: str | None = Query(default=None),
    session: Session = Depends(get_session),
) -> Response:
    bundle = compile_profile_contract(session)
    if view_slug is not None and view_slug not in bundle.contract.views:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vista no encontrada.")
    body = serialize_json_resume(build_json_resume(bundle.contract, view_slug))
    filename = f"resume-{view_slug}.json" if view_slug else "resume.json"
    return Response(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/diff", response_model=DiffResult)
def get_sync_diff(session: Session = Depends(get_session)) -> DiffResult:
    bundle = compile_profile_contract(session)
    return compute_diff_against_latest(session, bundle)


@router.get("/linkedin", response_model=LinkedInSyncResponse)
def get_linkedin_sync(session: Session = Depends(get_session)) -> LinkedInSyncResponse:
    bundle = compile_profile_contract(session)
    diff = compute_diff_against_latest(session, bundle)
    return LinkedInSyncResponse(
        has_changes=diff.has_changes,
        current_hash=diff.current_hash,
        linkedin_sync_md=diff.linkedin_sync_md,
        linkedin_blocks=diff.linkedin_blocks,
    )


@router.post("/publish", response_model=PublishResponse)
def publish_profile(
    payload: PublishRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> PublishResponse:
    if settings.hosted and payload.mode == "dry_run":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La exportación local solo funciona en el computador.",
        )
    try:
        outcome = execute_publish(
            session,
            mode=payload.mode,
            commit_message=payload.commit_message,
            force=payload.force,
            settings=settings,
        )
    except NoChangesToPublishError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except GitHubSyncError as exc:
        http_status = exc.status_code or status.HTTP_502_BAD_GATEWAY
        raise HTTPException(status_code=http_status, detail=exc.message) from exc

    return PublishResponse(
        snapshot=_to_snapshot_summary(outcome.snapshot),
        mode=outcome.mode,
        github_commit_sha=outcome.github_commit_sha,
        exported_files=outcome.exported_files,
        diff=outcome.diff,
    )


@router.get("/snapshots", response_model=list[SnapshotSummary])
def list_snapshots(session: Session = Depends(get_session)) -> list[SnapshotSummary]:
    snapshots = list(
        session.exec(
            select(PublishSnapshot).order_by(
                col(PublishSnapshot.published_at).desc(),
                col(PublishSnapshot.id).desc(),
            )
        ).all()
    )
    return [_to_snapshot_summary(s) for s in snapshots]


@router.get("/snapshots/{snapshot_id}", response_model=SnapshotDetail)
def get_snapshot(
    snapshot_id: str,
    session: Session = Depends(get_session),
) -> SnapshotDetail:
    snap = session.get(PublishSnapshot, snapshot_id)
    if snap is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Snapshot no encontrado.")
    return SnapshotDetail(
        id=snap.id,
        schema_version=snap.schema_version,
        payload_hash=snap.payload_hash,
        payload_json=snap.payload_json,
        diff_summary_md=snap.diff_summary_md,
        github_commit_sha=snap.github_commit_sha,
        mode=snap.mode,
        published_at=snap.published_at,
    )
