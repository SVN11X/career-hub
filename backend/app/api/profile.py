from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session

from app.db import get_session
from app.models import Profile, utc_now
from app.services.exporter import ensure_default_profile

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProfileUpdate(BaseModel):
    full_name: str = ""
    default_headline: str = ""
    summary: str = ""
    location: str = ""
    email: str = ""
    phone: str = ""
    links: dict[str, str] = Field(default_factory=dict)


class ProfileRead(BaseModel):
    id: str
    full_name: str
    default_headline: str
    summary: str
    location: str
    email: str
    phone: str
    links: dict[str, str]
    updated_at: datetime


def _to_read(profile: Profile) -> ProfileRead:
    return ProfileRead(
        id=profile.id,
        full_name=profile.full_name,
        default_headline=profile.default_headline,
        summary=profile.summary,
        location=profile.location,
        email=profile.email,
        phone=profile.phone,
        links=profile.get_links(),
        updated_at=profile.updated_at,
    )


@router.get("", response_model=ProfileRead)
def get_profile(session: Session = Depends(get_session)) -> ProfileRead:
    profile = ensure_default_profile(session)
    return _to_read(profile)


@router.put("", response_model=ProfileRead)
def update_profile(
    payload: ProfileUpdate,
    session: Session = Depends(get_session),
) -> ProfileRead:
    profile = ensure_default_profile(session)
    profile.full_name = payload.full_name.strip()
    profile.default_headline = payload.default_headline.strip()
    profile.summary = payload.summary.strip()
    profile.location = payload.location.strip()
    profile.email = payload.email.strip()
    profile.phone = payload.phone.strip()
    profile.set_links(payload.links)
    profile.updated_at = utc_now()
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return _to_read(profile)
