from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.api import (
    SkillBrief,
    load_skills_map,
    optional_period_date,
    period_date,
    sync_item_skills,
)
from app.db import get_session
from app.models import (
    VALID_CERT_STATUSES,
    Certification,
    delete_certification_cascade,
    generate_id,
)
from app.services.exporter import ensure_default_profile

router = APIRouter(prefix="/api/certifications", tags=["certifications"])


class CertificationPayload(BaseModel):
    id: str | None = None
    name: str = Field(min_length=1)
    issuer: str = Field(min_length=1)
    issue_date: str = Field(min_length=4)
    expiry_date: str | None = None
    credential_id: str | None = None
    credential_url: str | None = None
    status: str = "active"
    cost: Literal["paid", "free"] | None = None
    skill_ids: list[str] = Field(default_factory=list)
    skill_names: list[str] = Field(default_factory=list)


class CertificationRead(BaseModel):
    id: str
    profile_id: str
    name: str
    issuer: str
    issue_date: str
    expiry_date: str | None
    credential_id: str | None
    credential_url: str | None
    status: str
    cost: Literal["paid", "free"] | None = None
    skills: list[SkillBrief] = Field(default_factory=list)


def _validate_status(cert_status: str) -> str:
    if cert_status not in VALID_CERT_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Estado de certificación inválido: {cert_status}",
        )
    return cert_status


def _to_read(cert: Certification, skills: list[SkillBrief]) -> CertificationRead:
    return CertificationRead(
        id=cert.id,
        profile_id=cert.profile_id,
        name=cert.name,
        issuer=cert.issuer,
        issue_date=cert.issue_date,
        expiry_date=cert.expiry_date,
        credential_id=cert.credential_id,
        credential_url=cert.credential_url,
        status=cert.status,
        cost=cert.cost,  # type: ignore[arg-type]
        skills=skills,
    )


@router.get("", response_model=list[CertificationRead])
def list_certifications(session: Session = Depends(get_session)) -> list[CertificationRead]:
    profile = ensure_default_profile(session)
    certs = list(
        session.exec(select(Certification).where(Certification.profile_id == profile.id)).all()
    )
    certs.sort(
        key=lambda c: (
            -(
                int(c.issue_date.replace("-", "")[:6])
                if c.issue_date.replace("-", "")[:6].isdigit()
                else 0
            ),
            c.id,
        )
    )
    skills_map = load_skills_map(session, item_type="certification")
    return [_to_read(c, skills_map.get(c.id, [])) for c in certs]


@router.post("", response_model=CertificationRead, status_code=status.HTTP_201_CREATED)
def create_certification(
    payload: CertificationPayload,
    session: Session = Depends(get_session),
) -> CertificationRead:
    _validate_status(payload.status)
    profile = ensure_default_profile(session)
    cert = Certification(
        id=payload.id or generate_id(),
        profile_id=profile.id,
        name=payload.name.strip(),
        issuer=payload.issuer.strip(),
        issue_date=period_date(payload.issue_date),
        expiry_date=optional_period_date(payload.expiry_date),
        credential_id=payload.credential_id.strip() if payload.credential_id else None,
        credential_url=payload.credential_url.strip() if payload.credential_url else None,
        status=payload.status,
        cost=payload.cost,
    )
    session.add(cert)
    session.flush()
    skills = sync_item_skills(
        session,
        item_type="certification",
        item_id=cert.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(cert)
    return _to_read(cert, skills)


@router.put("/{certification_id}", response_model=CertificationRead)
def update_certification(
    certification_id: str,
    payload: CertificationPayload,
    session: Session = Depends(get_session),
) -> CertificationRead:
    _validate_status(payload.status)
    cert = session.get(Certification, certification_id)
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificación no encontrada.",
        )

    cert.name = payload.name.strip()
    cert.issuer = payload.issuer.strip()
    cert.issue_date = period_date(payload.issue_date)
    cert.expiry_date = optional_period_date(payload.expiry_date)
    cert.credential_id = payload.credential_id.strip() if payload.credential_id else None
    cert.credential_url = payload.credential_url.strip() if payload.credential_url else None
    cert.status = payload.status
    cert.cost = payload.cost
    session.add(cert)
    skills = sync_item_skills(
        session,
        item_type="certification",
        item_id=cert.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(cert)
    return _to_read(cert, skills)


@router.delete("/{certification_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_certification(
    certification_id: str,
    session: Session = Depends(get_session),
) -> Response:
    deleted = delete_certification_cascade(session, certification_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificación no encontrada.",
        )
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
