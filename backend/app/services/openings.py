"""Rules that decide how viable an opening from job-hunter still is."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Literal

from pydantic import BaseModel

Band = Literal["priority", "normal", "selective", "old"]
OpeningStatus = Literal["new", "reviewed", "applied", "discarded"]

PRIORITY_DAYS = 7
NORMAL_DAYS = 14
SELECTIVE_DAYS = 30
# Hunts run daily, so an opening missing this long was probably taken down.
UNSEEN_AFTER = timedelta(days=2)
# job-hunter asks these sources only for the last day, so it sees each opening once and a later
# absence says nothing. They close when job-hunter expires them.
SEEN_ONCE_SOURCES = frozenset({"linkedin", "indeed"})


class Opening(BaseModel):
    id: str
    company: str
    title: str
    url: str
    score: int
    status: OpeningStatus
    status_changed_at: datetime | None
    is_active: bool
    first_seen_at: datetime
    last_seen_at: datetime
    published_at: datetime | None
    age_days: int
    band: Band
    renewed: bool
    possibly_closed: bool
    description: str
    location: str
    modality: str
    seniority: str | None
    salary_min: float | None
    salary_max: float | None
    salary_currency: str | None
    matched_skills: list[str]
    missing_keywords: list[str]
    components: dict[str, float]
    recommended_view: str | None
    disqualified_reason: str | None


def freshness_band(age_days: int) -> Band:
    if age_days <= PRIORITY_DAYS:
        return "priority"
    if age_days <= NORMAL_DAYS:
        return "normal"
    if age_days <= SELECTIVE_DAYS:
        return "selective"
    return "old"


def build_opening(row: dict[str, Any], last_hunt_at: datetime | None, now: datetime) -> Opening:
    """Turn a stored row into an opening with its real age.

    Get on Board lets companies refresh the publication date, so the age counts from the
    earliest date known.
    """
    job, match = row["job"], row["match"]
    published = datetime.fromisoformat(job["published_at"]) if job.get("published_at") else None
    first_seen, last_seen = row["first_seen_at"], row["last_seen_at"]
    age_days = max(0, (now - min(published or first_seen, first_seen)).days)
    # Compared with the last hunt, not with today, so a paused hunt does not close everything.
    unseen = (
        last_hunt_at is not None
        and last_hunt_at - last_seen >= UNSEEN_AFTER
        and job.get("source") not in SEEN_ONCE_SOURCES
    )
    return Opening(
        id=row["fingerprint"],
        company=row["company"],
        title=row["title"],
        url=row["url"],
        score=row["score"],
        status=row["status"],
        status_changed_at=row["status_changed_at"],
        is_active=row["is_active"],
        first_seen_at=first_seen,
        last_seen_at=last_seen,
        published_at=published,
        age_days=age_days,
        band=freshness_band(age_days),
        renewed=published is not None and published > first_seen,
        possibly_closed=unseen or not row["is_active"],
        description=job.get("description") or "",
        location=job.get("location") or "",
        modality=job.get("modality") or "unknown",
        seniority=job.get("seniority"),
        salary_min=job.get("salary_min"),
        salary_max=job.get("salary_max"),
        salary_currency=job.get("salary_currency"),
        matched_skills=[skill["name"] for skill in match.get("matched_skills", [])],
        missing_keywords=match.get("missing_keywords", []),
        components=match.get("components", {}),
        recommended_view=match.get("recommended_view"),
        disqualified_reason=match.get("disqualified_reason"),
    )
