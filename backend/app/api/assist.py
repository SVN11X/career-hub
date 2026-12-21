from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.services.achievement_assist import AssistError, request_wording

router = APIRouter(prefix="/api/assist", tags=["assist"])


class AchievementWordingRequest(BaseModel):
    action_text: str = Field(min_length=1)
    metric_value: str | None = None
    impact_summary: str | None = None


class AchievementWordingResponse(BaseModel):
    suggestion: str
    model: str


@router.post("/achievement-wording", response_model=AchievementWordingResponse)
def suggest_achievement_wording(
    payload: AchievementWordingRequest,
    settings: Settings = Depends(get_settings),
) -> AchievementWordingResponse:
    """Ask the local model for clearer wording. Nothing is saved."""
    if not payload.action_text.strip():
        raise HTTPException(status_code=422, detail="Escribe primero la acción del logro.")
    try:
        suggestion = request_wording(
            base_url=settings.ollama_base_url,
            model=settings.ollama_model,
            action_text=payload.action_text,
            metric_value=payload.metric_value,
            impact_summary=payload.impact_summary,
        )
    except AssistError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return AchievementWordingResponse(suggestion=suggestion, model=settings.ollama_model)
