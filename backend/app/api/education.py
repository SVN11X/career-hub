from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.api import optional_period_date, period_date
from app.db import get_session
from app.models import Education, delete_education_cascade, generate_id
from app.services.exporter import ensure_default_profile

router = APIRouter(prefix="/api/education", tags=["education"])


class EducationPayload(BaseModel):
    id: str | None = None
    institution: str = Field(min_length=1)
    degree: str = Field(min_length=1)
    field_of_study: str = Field(min_length=1)
    start_date: str = Field(min_length=4)
    end_date: str | None = None
    thesis_title: str | None = None
    honors: str | None = None


class EducationRead(BaseModel):
    id: str
    profile_id: str
    institution: str
    degree: str
    field_of_study: str
    start_date: str
    end_date: str | None
    thesis_title: str | None
    honors: str | None


def _to_read(ed: Education) -> EducationRead:
    return EducationRead(
        id=ed.id,
        profile_id=ed.profile_id,
        institution=ed.institution,
        degree=ed.degree,
        field_of_study=ed.field_of_study,
        start_date=ed.start_date,
        end_date=ed.end_date,
        thesis_title=ed.thesis_title,
        honors=ed.honors,
    )


@router.get("", response_model=list[EducationRead])
def list_education(session: Session = Depends(get_session)) -> list[EducationRead]:
    profile = ensure_default_profile(session)
    items = list(session.exec(select(Education).where(Education.profile_id == profile.id)).all())
    items.sort(
        key=lambda ed: (
            -(
                int((ed.end_date or "9999-12").replace("-", "")[:6])
                if (ed.end_date or "9999-12").replace("-", "")[:6].isdigit()
                else 0
            ),
            -(
                int(ed.start_date.replace("-", "")[:6])
                if ed.start_date.replace("-", "")[:6].isdigit()
                else 0
            ),
            ed.id,
        )
    )
    return [_to_read(ed) for ed in items]


@router.post("", response_model=EducationRead, status_code=status.HTTP_201_CREATED)
def create_education(
    payload: EducationPayload,
    session: Session = Depends(get_session),
) -> EducationRead:
    profile = ensure_default_profile(session)
    ed = Education(
        id=payload.id or generate_id(),
        profile_id=profile.id,
        institution=payload.institution.strip(),
        degree=payload.degree.strip(),
        field_of_study=payload.field_of_study.strip(),
        start_date=period_date(payload.start_date),
        end_date=optional_period_date(payload.end_date),
        thesis_title=payload.thesis_title.strip() if payload.thesis_title else None,
        honors=payload.honors.strip() if payload.honors else None,
    )
    session.add(ed)
    session.commit()
    session.refresh(ed)
    return _to_read(ed)


@router.put("/{education_id}", response_model=EducationRead)
def update_education(
    education_id: str,
    payload: EducationPayload,
    session: Session = Depends(get_session),
) -> EducationRead:
    ed = session.get(Education, education_id)
    if ed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Educación no encontrada."
        )

    ed.institution = payload.institution.strip()
    ed.degree = payload.degree.strip()
    ed.field_of_study = payload.field_of_study.strip()
    ed.start_date = period_date(payload.start_date)
    ed.end_date = optional_period_date(payload.end_date)
    ed.thesis_title = payload.thesis_title.strip() if payload.thesis_title else None
    ed.honors = payload.honors.strip() if payload.honors else None
    session.add(ed)
    session.commit()
    session.refresh(ed)
    return _to_read(ed)


@router.delete("/{education_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_education(
    education_id: str,
    session: Session = Depends(get_session),
) -> Response:
    deleted = delete_education_cascade(session, education_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Educación no encontrada."
        )
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
