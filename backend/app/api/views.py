from __future__ import annotations

import re
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, delete, select

from app.db import get_session
from app.models import (
    VALID_VIEW_ITEM_TYPES,
    TargetView,
    ViewSelection,
    delete_view_cascade,
    generate_id,
)

router = APIRouter(prefix="/api/views", tags=["views"])

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class ViewSelectionItem(BaseModel):
    item_type: str
    item_id: str
    sort_order: int = 0
    is_visible: bool = True


class ViewSelectionRead(BaseModel):
    id: str
    view_id: str
    item_type: str
    item_id: str
    sort_order: int
    is_visible: bool


class TargetViewCreate(BaseModel):
    id: str | None = None
    slug: str = Field(min_length=1)
    display_name: str = Field(min_length=1)
    custom_headline: str | None = None
    custom_summary: str | None = None
    cv_template: str = "classic"
    is_default: bool = False
    clone_from_view_id: str | None = None


class TargetViewUpdate(BaseModel):
    slug: str = Field(min_length=1)
    display_name: str = Field(min_length=1)
    custom_headline: str | None = None
    custom_summary: str | None = None
    cv_template: str = "classic"
    is_default: bool = False


class TargetViewRead(BaseModel):
    id: str
    slug: str
    display_name: str
    custom_headline: str | None
    custom_summary: str | None
    cv_template: str
    is_default: bool
    selections: list[ViewSelectionRead] = Field(default_factory=list)


class UpdateSelectionsPayload(BaseModel):
    selections: list[ViewSelectionItem] = Field(default_factory=list)


def _normalize_slug(raw_slug: str) -> str:
    slug = raw_slug.strip().lower().replace(" ", "-")
    if not SLUG_RE.match(slug):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El slug debe usar solo minúsculas, números y guiones (ej. 'data-ai').",
        )
    return slug


def _clear_other_defaults(session: Session, exclude_view_id: str) -> None:
    others = list(
        session.exec(
            select(TargetView).where(
                TargetView.is_default == True,
                TargetView.id != exclude_view_id,
            )
        ).all()
    )
    for view in others:
        view.is_default = False
        session.add(view)


def _load_view_read(session: Session, view: TargetView) -> TargetViewRead:
    sels = list(
        session.exec(select(ViewSelection).where(ViewSelection.view_id == view.id)).all()
    )
    sels.sort(key=lambda s: (s.sort_order, s.item_type, s.item_id))
    return TargetViewRead(
        id=view.id,
        slug=view.slug,
        display_name=view.display_name,
        custom_headline=view.custom_headline,
        custom_summary=view.custom_summary,
        cv_template=view.cv_template,
        is_default=view.is_default,
        selections=[
            ViewSelectionRead(
                id=s.id,
                view_id=s.view_id,
                item_type=s.item_type,
                item_id=s.item_id,
                sort_order=s.sort_order,
                is_visible=s.is_visible,
            )
            for s in sels
        ],
    )


@router.get("", response_model=list[TargetViewRead])
def list_views(session: Session = Depends(get_session)) -> list[TargetViewRead]:
    views = list(session.exec(select(TargetView)).all())
    views.sort(key=lambda v: (0 if v.is_default else 1, v.slug, v.id))

    all_sels = list(session.exec(select(ViewSelection)).all())
    sels_by_view: dict[str, list[ViewSelection]] = defaultdict(list)
    for sel in all_sels:
        sels_by_view[sel.view_id].append(sel)

    result: list[TargetViewRead] = []
    for view in views:
        ordered = sorted(
            sels_by_view.get(view.id, []),
            key=lambda s: (s.sort_order, s.item_type, s.item_id),
        )
        result.append(
            TargetViewRead(
                id=view.id,
                slug=view.slug,
                display_name=view.display_name,
                custom_headline=view.custom_headline,
                custom_summary=view.custom_summary,
                cv_template=view.cv_template,
                is_default=view.is_default,
                selections=[
                    ViewSelectionRead(
                        id=s.id,
                        view_id=s.view_id,
                        item_type=s.item_type,
                        item_id=s.item_id,
                        sort_order=s.sort_order,
                        is_visible=s.is_visible,
                    )
                    for s in ordered
                ],
            )
        )
    return result


@router.post("", response_model=TargetViewRead, status_code=status.HTTP_201_CREATED)
def create_view(
    payload: TargetViewCreate,
    session: Session = Depends(get_session),
) -> TargetViewRead:
    slug = _normalize_slug(payload.slug)
    existing = session.exec(select(TargetView).where(TargetView.slug == slug)).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe una vista con el slug '{slug}'.",
        )

    view = TargetView(
        id=payload.id or generate_id(),
        slug=slug,
        display_name=payload.display_name.strip(),
        custom_headline=payload.custom_headline.strip() if payload.custom_headline else None,
        custom_summary=payload.custom_summary.strip() if payload.custom_summary else None,
        cv_template=payload.cv_template.strip() or "classic",
        is_default=payload.is_default,
    )
    if view.is_default:
        _clear_other_defaults(session, view.id)

    session.add(view)
    session.flush()

    if payload.clone_from_view_id:
        source_view = session.get(TargetView, payload.clone_from_view_id)
        if source_view is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Vista origen para duplicar no encontrada.",
            )
        source_sels = list(
            session.exec(
                select(ViewSelection).where(ViewSelection.view_id == source_view.id)
            ).all()
        )
        for src in source_sels:
            session.add(
                ViewSelection(
                    id=generate_id(),
                    view_id=view.id,
                    item_type=src.item_type,
                    item_id=src.item_id,
                    sort_order=src.sort_order,
                    is_visible=src.is_visible,
                )
            )

    session.commit()
    session.refresh(view)
    return _load_view_read(session, view)


@router.get("/{view_id}", response_model=TargetViewRead)
def get_view(view_id: str, session: Session = Depends(get_session)) -> TargetViewRead:
    view = session.get(TargetView, view_id)
    if view is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vista no encontrada.")
    return _load_view_read(session, view)


@router.put("/{view_id}", response_model=TargetViewRead)
def update_view(
    view_id: str,
    payload: TargetViewUpdate,
    session: Session = Depends(get_session),
) -> TargetViewRead:
    view = session.get(TargetView, view_id)
    if view is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vista no encontrada.")

    slug = _normalize_slug(payload.slug)
    duplicate = session.exec(
        select(TargetView).where(TargetView.slug == slug, TargetView.id != view_id)
    ).first()
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe otra vista con el slug '{slug}'.",
        )

    view.slug = slug
    view.display_name = payload.display_name.strip()
    view.custom_headline = payload.custom_headline.strip() if payload.custom_headline else None
    view.custom_summary = payload.custom_summary.strip() if payload.custom_summary else None
    view.cv_template = payload.cv_template.strip() or "classic"
    view.is_default = payload.is_default
    if view.is_default:
        _clear_other_defaults(session, view.id)

    session.add(view)
    session.commit()
    session.refresh(view)
    return _load_view_read(session, view)


@router.delete("/{view_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_view(view_id: str, session: Session = Depends(get_session)) -> Response:
    deleted = delete_view_cascade(session, view_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vista no encontrada.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{view_id}/selections", response_model=TargetViewRead)
def replace_view_selections(
    view_id: str,
    payload: UpdateSelectionsPayload,
    session: Session = Depends(get_session),
) -> TargetViewRead:
    view = session.get(TargetView, view_id)
    if view is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vista no encontrada.")

    for item in payload.selections:
        if item.item_type not in VALID_VIEW_ITEM_TYPES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"item_type inválido en selección: '{item.item_type}'.",
            )

    session.exec(delete(ViewSelection).where(ViewSelection.view_id == view_id))
    session.flush()

    seen: set[tuple[str, str]] = set()
    for item in payload.selections:
        key = (item.item_type, item.item_id)
        if key in seen:
            continue
        seen.add(key)
        session.add(
            ViewSelection(
                id=generate_id(),
                view_id=view_id,
                item_type=item.item_type,
                item_id=item.item_id,
                sort_order=item.sort_order,
                is_visible=item.is_visible,
            )
        )

    session.commit()
    session.refresh(view)
    return _load_view_read(session, view)
