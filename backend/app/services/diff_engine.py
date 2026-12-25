from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field
from sqlmodel import Session, col, select

from app.models import PublishSnapshot
from app.services.exporter import ExportBundle

ChangeType = Literal["added", "modified", "removed"]


class DiffItem(BaseModel):
    section: str
    item_id: str
    label: str
    change_type: ChangeType
    details: list[str] = Field(default_factory=list)


class LinkedInBlock(BaseModel):
    section_key: str
    title: str
    change_type: ChangeType
    copy_text: str


class DiffResult(BaseModel):
    has_changes: bool
    is_initial_publish: bool
    current_hash: str
    last_published_hash: str | None = None
    last_published_at: str | None = None
    changed_sections: list[str] = Field(default_factory=list)
    items: list[DiffItem] = Field(default_factory=list)
    linkedin_blocks: list[LinkedInBlock] = Field(default_factory=list)
    linkedin_sync_md: str = ""


def get_latest_snapshot(session: Session) -> PublishSnapshot | None:
    return session.exec(
        select(PublishSnapshot).order_by(
            col(PublishSnapshot.published_at).desc(), col(PublishSnapshot.id).desc()
        )
    ).first()


def _format_achievement_bullet(ach: dict[str, Any]) -> str:
    impact = (ach.get("impact_summary") or "").strip()
    text = ach["action_text"].strip()
    if impact:
        text = text.rstrip(".")
    if ach.get("metric_value"):
        text += f" [{ach['metric_value'].strip()}]"
    if impact:
        text += f". {impact}"
    return f"- {text}"


def _format_experience_linkedin(exp: dict[str, Any]) -> str:
    end_label = "Presente" if exp.get("is_current") or not exp.get("end_date") else exp["end_date"]
    header = f"{exp['role_title']} | {exp['company']} ({exp['start_date']} – {end_label})"
    lines = [header]
    if exp.get("location"):
        lines.append(f"Ubicación: {exp['location']}")
    if exp.get("short_context"):
        lines.append(exp["short_context"].strip())
    for ach in exp.get("achievements", []):
        lines.append(_format_achievement_bullet(ach))
    return "\n".join(lines)


def _format_project_linkedin(proj: dict[str, Any]) -> str:
    tagline = proj["tagline"].strip()
    lines = [f"{proj['name']}: {tagline}" if tagline else proj["name"]]
    if proj.get("description"):
        lines.append(proj["description"].strip())
    if proj.get("repo_url"):
        lines.append(f"Repositorio: {proj['repo_url']}")
    if proj.get("demo_url"):
        lines.append(f"Demo: {proj['demo_url']}")
    for ach in proj.get("achievements", []):
        lines.append(_format_achievement_bullet(ach))
    if proj.get("skills"):
        lines.append(f"Tecnologías: {', '.join(proj['skills'])}")
    return "\n".join(lines)


def _format_certification_linkedin(cert: dict[str, Any]) -> str:
    lines = [f"{cert['name']}, {cert['issuer']} ({cert['issue_date']})"]
    if cert.get("credential_id"):
        lines.append(f"ID de credencial: {cert['credential_id']}")
    if cert.get("credential_url"):
        lines.append(f"URL: {cert['credential_url']}")
    return "\n".join(lines)


def _without_achievement_dates(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop achieved_on from nested achievements because LinkedIn does not show it."""
    return [
        {
            **item,
            "achievements": [
                {k: v for k, v in ach.items() if k != "achieved_on"}
                for ach in item.get("achievements", [])
            ],
        }
        for item in items
    ]


def _without_certification_cost(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop cost from certifications because LinkedIn does not show it."""
    return [{k: v for k, v in item.items() if k != "cost"} for item in items]


def _compare_keyed_collection(
    section: str,
    prev_items: list[dict[str, Any]],
    curr_items: list[dict[str, Any]],
    label_fn: Any,
) -> tuple[list[DiffItem], list[dict[str, Any]]]:
    prev_map = {item["id"]: item for item in prev_items}
    curr_map = {item["id"]: item for item in curr_items}

    diff_items: list[DiffItem] = []
    changed_current_records: list[dict[str, Any]] = []

    for item in curr_items:
        item_id = item["id"]
        if item_id not in prev_map:
            diff_items.append(
                DiffItem(
                    section=section,
                    item_id=item_id,
                    label=label_fn(item),
                    change_type="added",
                    details=["Elemento agregado."],
                )
            )
            changed_current_records.append(item)
        elif prev_map[item_id] != item:
            changed_fields = sorted(
                key
                for key in set(prev_map[item_id].keys()) | set(item.keys())
                if prev_map[item_id].get(key) != item.get(key)
            )
            diff_items.append(
                DiffItem(
                    section=section,
                    item_id=item_id,
                    label=label_fn(item),
                    change_type="modified",
                    details=[f"Campos modificados: {', '.join(changed_fields)}"],
                )
            )
            changed_current_records.append(item)

    for item in prev_items:
        item_id = item["id"]
        if item_id not in curr_map:
            diff_items.append(
                DiffItem(
                    section=section,
                    item_id=item_id,
                    label=label_fn(item),
                    change_type="removed",
                    details=["Elemento eliminado."],
                )
            )

    return diff_items, changed_current_records


def _render_linkedin_markdown(
    blocks: list[LinkedInBlock],
    *,
    has_changes: bool,
    current_hash: str,
) -> str:
    lines = [
        "# LinkedIn Sync: bloques actualizados",
        "",
        f"> Payload SHA-256: `{current_hash[:12]}`",
        "",
    ]
    if not has_changes:
        lines.append("Sin cambios pendientes respecto al último snapshot publicado.")
        return "\n".join(lines) + "\n"

    if not blocks:
        lines.append(
            "Los cambios detectados afectan únicamente a vistas internas de CV o metadatos no reflejados en LinkedIn."
        )
        return "\n".join(lines) + "\n"

    for block in blocks:
        lines.extend(
            [
                f"## {block.title}",
                "",
                "```text",
                block.copy_text.strip(),
                "```",
                "",
            ]
        )
    return "\n".join(lines).rstrip() + "\n"


def compute_diff_against_payload(
    current_bundle: ExportBundle,
    previous_payload: dict[str, Any] | None,
    *,
    last_published_hash: str | None = None,
    last_published_at: str | None = None,
) -> DiffResult:
    """Compare current compiled payload against a previous snapshot payload."""
    curr = current_bundle.payload_dict
    is_initial = previous_payload is None

    if not is_initial and last_published_hash == current_bundle.payload_hash:
        return DiffResult(
            has_changes=False,
            is_initial_publish=False,
            current_hash=current_bundle.payload_hash,
            last_published_hash=last_published_hash,
            last_published_at=last_published_at,
            changed_sections=[],
            items=[],
            linkedin_blocks=[],
            linkedin_sync_md=_render_linkedin_markdown(
                [],
                has_changes=False,
                current_hash=current_bundle.payload_hash,
            ),
        )

    prev = previous_payload or {}
    prev_identity = prev.get("identity", {})
    curr_identity = curr.get("identity", {})

    diff_items: list[DiffItem] = []
    linkedin_blocks: list[LinkedInBlock] = []
    changed_sections: list[str] = []

    # 1. Headline (Titular)
    prev_headline = prev_identity.get("default_headline", "")
    curr_headline = curr_identity.get("default_headline", "")
    if (is_initial and curr_headline) or (not is_initial and prev_headline != curr_headline):
        change_type: ChangeType = "added" if is_initial else "modified"
        changed_sections.append("headline")
        diff_items.append(
            DiffItem(
                section="headline",
                item_id="identity.default_headline",
                label="Titular profesional",
                change_type=change_type,
                details=[f"Anterior: {prev_headline or '(vacío)'}", f"Nuevo: {curr_headline}"],
            )
        )
        if curr_headline:
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="headline",
                    title="Titular",
                    change_type=change_type,
                    copy_text=curr_headline,
                )
            )

    # 2. Summary / About (Acerca de)
    prev_summary = prev_identity.get("summary", "")
    curr_summary = curr_identity.get("summary", "")
    if (is_initial and curr_summary) or (not is_initial and prev_summary != curr_summary):
        change_type = "added" if is_initial else "modified"
        changed_sections.append("about")
        diff_items.append(
            DiffItem(
                section="about",
                item_id="identity.summary",
                label="Acerca de (Resumen)",
                change_type=change_type,
                details=["Resumen profesional actualizado."],
            )
        )
        if curr_summary:
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="about",
                    title="Acerca de",
                    change_type=change_type,
                    copy_text=curr_summary,
                )
            )

    # Other identity contact fields
    other_identity_keys = ("full_name", "location", "email", "phone", "links", "languages")
    changed_contact = [
        k for k in other_identity_keys if prev_identity.get(k) != curr_identity.get(k)
    ]
    if changed_contact and not (
        is_initial and not any(curr_identity.get(k) for k in other_identity_keys)
    ):
        changed_sections.append("identity")
        diff_items.append(
            DiffItem(
                section="identity",
                item_id="identity.contact",
                label="Datos de contacto, enlaces e idiomas",
                change_type="added" if is_initial else "modified",
                details=[f"Campos: {', '.join(changed_contact)}"],
            )
        )

    # 3. Experiences
    exp_diffs, exp_changed = _compare_keyed_collection(
        "experiences",
        _without_achievement_dates(prev.get("experiences", [])),
        _without_achievement_dates(curr.get("experiences", [])),
        lambda e: f"{e['role_title']} @ {e['company']}",
    )
    if exp_diffs:
        changed_sections.append("experiences")
        diff_items.extend(exp_diffs)
        if exp_changed:
            block_text = "\n\n---\n\n".join(_format_experience_linkedin(e) for e in exp_changed)
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="experiences",
                    title="Experiencia",
                    change_type="added" if is_initial else "modified",
                    copy_text=block_text,
                )
            )

    # 4. Projects
    proj_diffs, proj_changed = _compare_keyed_collection(
        "projects",
        _without_achievement_dates(prev.get("projects", [])),
        _without_achievement_dates(curr.get("projects", [])),
        lambda p: p["name"],
    )
    if proj_diffs:
        changed_sections.append("projects")
        diff_items.extend(proj_diffs)
        if proj_changed:
            block_text = "\n\n---\n\n".join(_format_project_linkedin(p) for p in proj_changed)
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="projects",
                    title="Proyectos",
                    change_type="added" if is_initial else "modified",
                    copy_text=block_text,
                )
            )

    # 5. Education
    edu_diffs, _ = _compare_keyed_collection(
        "education",
        prev.get("education", []),
        curr.get("education", []),
        lambda ed: f"{ed['degree']}, {ed['institution']}",
    )
    if edu_diffs:
        changed_sections.append("education")
        diff_items.extend(edu_diffs)

    # 6. Certifications
    cert_diffs, cert_changed = _compare_keyed_collection(
        "certifications",
        _without_certification_cost(prev.get("certifications", [])),
        _without_certification_cost(curr.get("certifications", [])),
        lambda c: f"{c['name']} ({c['issuer']})",
    )
    if cert_diffs:
        changed_sections.append("certifications")
        diff_items.extend(cert_diffs)
        if cert_changed:
            block_text = "\n\n".join(_format_certification_linkedin(c) for c in cert_changed)
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="certifications",
                    title="Certificaciones",
                    change_type="added" if is_initial else "modified",
                    copy_text=block_text,
                )
            )

    # 7. Skills
    skill_diffs, _ = _compare_keyed_collection(
        "skills",
        prev.get("skills_catalog", []),
        curr.get("skills_catalog", []),
        lambda s: f"{s['name']} ({s['category']})",
    )
    if skill_diffs:
        changed_sections.append("skills")
        diff_items.extend(skill_diffs)
        curr_skill_names = [s["name"] for s in curr.get("skills_catalog", [])]
        if curr_skill_names:
            added_names = [d.label.split(" (")[0] for d in skill_diffs if d.change_type == "added"]
            removed_names = [
                d.label.split(" (")[0] for d in skill_diffs if d.change_type == "removed"
            ]
            lines = [
                f"Lista completa de Skills ({len(curr_skill_names)}): {', '.join(curr_skill_names)}"
            ]
            if added_names:
                lines.append(f"Nuevas para añadir en LinkedIn: {', '.join(added_names)}")
            if removed_names:
                lines.append(f"Retiradas del catálogo: {', '.join(removed_names)}")
            linkedin_blocks.append(
                LinkedInBlock(
                    section_key="skills",
                    title="Skills",
                    change_type="added" if is_initial else "modified",
                    copy_text="\n".join(lines),
                )
            )

    # 8. Target Views (tracked in diff, not a LinkedIn copy section)
    prev_views = prev.get("views", {})
    curr_views = curr.get("views", {})
    view_diffs: list[DiffItem] = []
    for slug, view_data in sorted(curr_views.items()):
        if slug not in prev_views:
            view_diffs.append(
                DiffItem(
                    section="views",
                    item_id=slug,
                    label=f"Vista '{view_data['display_name']}' ({slug})",
                    change_type="added",
                    details=["Vista objetivo creada."],
                )
            )
        elif prev_views[slug] != view_data:
            view_diffs.append(
                DiffItem(
                    section="views",
                    item_id=slug,
                    label=f"Vista '{view_data['display_name']}' ({slug})",
                    change_type="modified",
                    details=["Configuración o ítems seleccionados actualizados."],
                )
            )
    for slug, view_data in sorted(prev_views.items()):
        if slug not in curr_views:
            view_diffs.append(
                DiffItem(
                    section="views",
                    item_id=slug,
                    label=f"Vista '{view_data.get('display_name', slug)}' ({slug})",
                    change_type="removed",
                    details=["Vista objetivo eliminada."],
                )
            )
    if view_diffs:
        changed_sections.append("views")
        diff_items.extend(view_diffs)

    has_changes = bool(diff_items) or (last_published_hash != current_bundle.payload_hash)
    linkedin_md = _render_linkedin_markdown(
        linkedin_blocks,
        has_changes=has_changes,
        current_hash=current_bundle.payload_hash,
    )

    return DiffResult(
        has_changes=has_changes,
        is_initial_publish=is_initial,
        current_hash=current_bundle.payload_hash,
        last_published_hash=last_published_hash,
        last_published_at=last_published_at,
        changed_sections=changed_sections,
        items=diff_items,
        linkedin_blocks=linkedin_blocks,
        linkedin_sync_md=linkedin_md,
    )


def compute_diff_against_latest(
    session: Session,
    current_bundle: ExportBundle,
) -> DiffResult:
    """Compute structured diff and linkedin_sync.md against latest publish snapshot."""
    latest = get_latest_snapshot(session)
    if latest is None:
        return compute_diff_against_payload(current_bundle, None)

    try:
        prev_payload = json.loads(latest.payload_json)
    except json.JSONDecodeError:
        prev_payload = {}

    published_at_str = latest.published_at.isoformat() if latest.published_at is not None else None
    return compute_diff_against_payload(
        current_bundle,
        prev_payload,
        last_published_hash=latest.payload_hash,
        last_published_at=published_at_str,
    )
