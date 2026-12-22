from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.db import get_session
from app.models import Achievement, Certification, Education, Experience, Skill
from app.services.exporter import _is_past, ensure_default_profile
from app.services.linkedin_import import (
    ImportInputError,
    compare_export,
    date_value,
    decode_files,
    parse_export,
)

router = APIRouter(prefix="/api/import", tags=["import"])


class UploadedFile(BaseModel):
    name: str = Field(min_length=1)
    content_base64: str


class PreviewRequest(BaseModel):
    files: list[UploadedFile] = Field(min_length=1)


class ApplyRequest(PreviewRequest):
    keys: list[str] = Field(default_factory=list)


def _load_current(session: Session) -> dict[str, Any]:
    profile = ensure_default_profile(session)
    achievements = list(
        session.exec(select(Achievement).where(Achievement.parent_type == "experience")).all()
    )
    experiences = []
    for exp in session.exec(select(Experience).where(Experience.profile_id == profile.id)).all():
        own = sorted(
            (a for a in achievements if a.parent_id == exp.id),
            key=lambda a: (-a.priority_weight, a.id),
        )
        experiences.append(
            {
                "id": exp.id,
                "company": exp.company,
                "role_title": exp.role_title,
                "location": exp.location,
                "start_date": exp.start_date,
                "end_date": exp.end_date,
                "is_current": exp.is_current,
                "short_context": exp.short_context,
                "achievements": [
                    {
                        "action_text": a.action_text,
                        "metric_value": a.metric_value,
                        "impact_summary": a.impact_summary,
                    }
                    for a in own
                ],
            }
        )
    return {
        "profile": {
            "full_name": profile.full_name,
            "default_headline": profile.default_headline,
            "summary": profile.summary,
            "location": profile.location,
        },
        "experiences": experiences,
        "education": [
            {
                "id": e.id,
                "institution": e.institution,
                "degree": e.degree,
                "field_of_study": e.field_of_study,
            }
            for e in session.exec(select(Education).where(Education.profile_id == profile.id)).all()
        ],
        "certifications": [
            {
                "id": c.id,
                "name": c.name,
                "issuer": c.issuer,
                "credential_url": c.credential_url,
                "credential_id": c.credential_id,
            }
            for c in session.exec(
                select(Certification).where(Certification.profile_id == profile.id)
            ).all()
        ],
        "skills": [
            {"id": s.id, "name": s.name, "aliases": s.get_aliases()}
            for s in session.exec(select(Skill)).all()
        ],
    }


def _parse_request(payload: PreviewRequest) -> dict[str, Any]:
    try:
        files = decode_files([(f.name, f.content_base64) for f in payload.files])
        return parse_export(files)
    except ImportInputError as exc:
        message = str(exc)
        code = 413 if "límite" in message else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=message) from exc


@router.post("/linkedin/preview")
def preview_linkedin_import(
    payload: PreviewRequest,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    parsed = _parse_request(payload)
    if not parsed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "No se encontraron archivos reconocidos. Sube el zip de LinkedIn o alguno de "
                "Profile.csv, Positions.csv, Education.csv, Certifications.csv y Skills.csv."
            ),
        )
    return {"sections": compare_export(parsed, _load_current(session))}


def _create_item(session: Session, profile_id: str, section: str, item: dict[str, Any]) -> None:
    if section == "experiences":
        end = item["end"]
        session.add(
            Experience(
                profile_id=profile_id,
                company=item["company"],
                role_title=item["title"],
                location=item["location"],
                start_date=date_value(item["start"]),
                end_date=date_value(end),
                is_current=end is None,
                short_context=item["description"],
            )
        )
    elif section == "education":
        session.add(
            Education(
                profile_id=profile_id,
                institution=item["institution"],
                degree=item["degree"],
                field_of_study=item["field_of_study"],
                start_date=date_value(item["start"]),
                end_date=date_value(item["end"]),
                honors=item["honors"] or None,
            )
        )
    elif section == "certifications":
        expiry = date_value(item["end"])
        session.add(
            Certification(
                profile_id=profile_id,
                name=item["name"],
                issuer=item["issuer"],
                issue_date=date_value(item["start"]),
                expiry_date=expiry,
                credential_id=item["credential_id"] or None,
                credential_url=item["credential_url"] or None,
                status="expired" if _is_past(expiry, datetime.now(UTC).date()) else "active",
            )
        )
    else:
        session.add(Skill(name=item["name"]))


@router.post("/linkedin/apply")
def apply_linkedin_import(
    payload: ApplyRequest,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Create the selected new items. Existing records are never updated or deleted."""
    parsed = _parse_request(payload)
    comparison = compare_export(parsed, _load_current(session))
    profile = ensure_default_profile(session)
    selected = set(payload.keys)
    created: list[str] = []
    skipped: list[dict[str, str]] = []
    for section in ("experiences", "education", "certifications", "skills"):
        by_key = {item["key"]: item for item in parsed.get(section, [])}
        new_keys = {n["key"]: n for n in comparison[section]["new"]}
        for key in sorted(selected & set(by_key)):
            entry = new_keys.get(key)
            if entry is None:
                skipped.append({"key": key, "reason": "Ya existe en career-hub."})
            elif not entry["importable"]:
                skipped.append({"key": key, "reason": entry["reason"] or "No se puede importar."})
            else:
                _create_item(session, profile.id, section, by_key[key])
                created.append(key)
    for key in sorted(selected - set(created) - {s["key"] for s in skipped}):
        skipped.append({"key": key, "reason": "No está en los archivos subidos."})
    session.commit()
    return {"created": created, "skipped": skipped}
