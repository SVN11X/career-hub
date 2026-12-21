from __future__ import annotations

import json
import sys
from pathlib import Path

from sqlmodel import Session, select

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db import engine, init_db
from app.models import (
    Achievement,
    Certification,
    Education,
    Experience,
    ItemSkill,
    Profile,
    Project,
    Skill,
    TargetView,
    ViewSelection,
    utc_now,
)


def _upsert(session: Session, model_cls: type, obj_id: str, values: dict) -> None:
    existing = session.get(model_cls, obj_id)
    if existing is None:
        session.add(model_cls(id=obj_id, **values))
    else:
        for key, val in values.items():
            setattr(existing, key, val)
        session.add(existing)


def seed_database(session: Session) -> dict[str, int]:
    """Populate realistic, idempotent sample career data using stable slug IDs."""
    _upsert(
        session,
        Profile,
        "primary",
        {
            "full_name": "Valentina Morales Reyes",
            "default_headline": "Senior Software & AI Data Engineer | Python, FastAPI, Distributed Systems",
            "summary": (
                "Ingeniera de software con más de 7 años diseñando plataformas backend resilientes, "
                "pipelines de datos analíticos y sistemas de IA aplicados a producción. Enfocada en "
                "arquitecturas mantenibles, observabilidad end-to-end y entregas orientadas a métricas de negocio."
            ),
            "location": "Santiago, Chile (Remoto)",
            "email": "valentina.morales@example.com",
            "phone": "+56 9 8421 0042",
            "links_json": json.dumps(
                {
                    "github": "https://github.com/vmorales-dev",
                    "linkedin": "https://www.linkedin.com/in/valentina-morales-dev",
                    "portfolio": "https://vmorales.dev",
                },
                sort_keys=True,
            ),
            "updated_at": utc_now(),
        },
    )
    session.flush()

    skills_data = [
        ("skill-python", "Python", "language", 5, ["Python 3", "CPython", "Py3.12"]),
        ("skill-typescript", "TypeScript", "language", 4, ["TS", "Typed JavaScript"]),
        ("skill-sql", "SQL", "data", 5, ["PostgreSQL", "SQLite", "Analytical SQL"]),
        ("skill-fastapi", "FastAPI", "framework", 5, ["Starlette", "Pydantic"]),
        ("skill-react", "React", "framework", 4, ["React 18", "ReactJS"]),
        ("skill-aws", "AWS", "cloud", 4, ["Amazon Web Services", "ECS", "Lambda", "S3"]),
        ("skill-docker", "Docker", "tool", 5, ["Containers", "OCI"]),
        ("skill-dbt", "dbt", "data", 4, ["dbt Core", "Data Build Tool"]),
        ("skill-spark", "Apache Spark", "data", 4, ["PySpark", "Spark SQL"]),
        ("skill-llm", "LLM Systems", "ai", 4, ["RAG", "AI Agents", "Prompt Engineering"]),
        ("skill-pytorch", "PyTorch", "ai", 3, ["Deep Learning", "Torch"]),
        (
            "skill-leadership",
            "Technical Leadership",
            "soft",
            4,
            ["Mentoring", "Architecture Review"],
        ),
    ]
    for sid, name, category, proficiency, aliases in skills_data:
        _upsert(
            session,
            Skill,
            sid,
            {
                "name": name,
                "category": category,
                "proficiency": proficiency,
                "aliases_json": json.dumps(sorted(aliases), ensure_ascii=False),
            },
        )
    session.flush()

    experiences_data = [
        (
            "exp-andina-staff",
            {
                "profile_id": "primary",
                "company": "Andina Cloud Analytics",
                "role_title": "Lead Platform & AI Engineer",
                "employment_type": "full_time",
                "location": "Santiago, Chile (Híbrido)",
                "start_date": "2023-03",
                "end_date": None,
                "is_current": True,
                "short_context": (
                    "Liderazgo técnico de la plataforma de ingestión analítica y asistentes LLM "
                    "para 45 clientes empresariales en LATAM."
                ),
            },
        ),
        (
            "exp-nube-senior",
            {
                "profile_id": "primary",
                "company": "NubeFin Tech",
                "role_title": "Senior Backend Engineer",
                "employment_type": "full_time",
                "location": "Remoto (LATAM)",
                "start_date": "2020-06",
                "end_date": "2023-02",
                "is_current": False,
                "short_context": (
                    "Arquitectura de microservicios de conciliación financiera y APIs de pagos "
                    "de alta disponibilidad."
                ),
            },
        ),
        (
            "exp-surdata-eng",
            {
                "profile_id": "primary",
                "company": "SurData Labs",
                "role_title": "Data & Software Engineer",
                "employment_type": "full_time",
                "location": "Santiago, Chile",
                "start_date": "2018-04",
                "end_date": "2020-05",
                "is_current": False,
                "short_context": (
                    "Desarrollo de pipelines ETL batch y dashboards operativos para logística retail."
                ),
            },
        ),
    ]
    for eid, values in experiences_data:
        _upsert(session, Experience, eid, values)
    session.flush()

    projects_data = [
        (
            "proj-career-hub",
            {
                "profile_id": "primary",
                "name": "Career Hub SSOT",
                "tagline": "Plataforma local-first para gestionar perfiles y vistas de CV con contratos JSON deterministas",
                "description": (
                    "Aplicación full-stack con FastAPI, SQLite y React que unifica experiencia, logros y "
                    "skills, generando diffs accionables para LinkedIn y commits atómicos hacia GitHub."
                ),
                "repo_url": "https://github.com/vmorales-dev/career-hub",
                "demo_url": "https://vmorales.dev/career-hub",
                "status": "active",
                "is_featured_github": True,
            },
        ),
        (
            "proj-rag-eval",
            {
                "profile_id": "primary",
                "name": "RAG Eval Harness",
                "tagline": "Suite reproducible de evaluación de recuperación semántica y fidelidad para LLMs",
                "description": (
                    "CLI y librería Python que ejecuta benchmarks deterministas de precision@k, latencia "
                    "y detección de alucinaciones sobre corpus técnicos en CI."
                ),
                "repo_url": "https://github.com/vmorales-dev/rag-eval-harness",
                "demo_url": None,
                "status": "completed",
                "is_featured_github": True,
            },
        ),
    ]
    for pid, values in projects_data:
        _upsert(session, Project, pid, values)
    session.flush()

    achievements_data = [
        (
            "ach-andina-1",
            {
                "parent_type": "experience",
                "parent_id": "exp-andina-staff",
                "action_text": "Rediseñé el pipeline de ingestión streaming y el modelo semántico de consultas con FastAPI y dbt",
                "metric_value": "-58% latencia p95",
                "impact_summary": "Redujo el tiempo de respuesta analítico de 4.2s a 1.7s soportando 3x más tráfico concurrente",
                "priority_weight": 30,
            },
        ),
        (
            "ach-andina-2",
            {
                "parent_type": "experience",
                "parent_id": "exp-andina-staff",
                "action_text": "Implementé un sistema RAG con evaluación automatizada de fidelidad y citas verificables",
                "metric_value": "94% precisión evaluada",
                "impact_summary": "Disminuyó en 41% los tickets repetitivos de soporte técnico de nivel 1",
                "priority_weight": 20,
            },
        ),
        (
            "ach-andina-3",
            {
                "parent_type": "experience",
                "parent_id": "exp-andina-staff",
                "action_text": "Establecí estándares de arquitectura, revisión de RFCs y mentoría para un equipo de 6 ingenieros",
                "metric_value": "2.4x frecuencia de deploy",
                "impact_summary": "Aumentó la cadencia de releases semanales manteniendo tasa de rollback menor a 1%",
                "priority_weight": 10,
            },
        ),
        (
            "ach-nube-1",
            {
                "parent_type": "experience",
                "parent_id": "exp-nube-senior",
                "action_text": "Construí el motor idempotente de conciliación multi-moneda en Python y PostgreSQL",
                "metric_value": "99.98% disponibilidad",
                "impact_summary": "Procesó más de USD 120M anuales eliminando descuadres manuales de cierre contable",
                "priority_weight": 20,
            },
        ),
        (
            "ach-nube-2",
            {
                "parent_type": "experience",
                "parent_id": "exp-nube-senior",
                "action_text": "Migré servicios críticos a contenedores Docker sobre AWS ECS con autoscaling basado en colas",
                "metric_value": "-34% costo cloud",
                "impact_summary": "Ahorro mensual sostenido de USD 8.5K en infraestructura de cómputo",
                "priority_weight": 10,
            },
        ),
        (
            "ach-surdata-1",
            {
                "parent_type": "experience",
                "parent_id": "exp-surdata-eng",
                "action_text": "Automatizó pipelines diarios de inventario en PySpark y SQL para 180 tiendas",
                "metric_value": "4h ahorradas/día",
                "impact_summary": "Permitió visibilidad temprana de quiebres de stock antes de la apertura comercial",
                "priority_weight": 10,
            },
        ),
        (
            "ach-proj-career-1",
            {
                "parent_type": "project",
                "parent_id": "proj-career-hub",
                "action_text": "Diseñé el motor determinista de exportación JSON y sincronización atómica con GitHub Git Data API",
                "metric_value": "0 diffs ruidosos",
                "impact_summary": "Permite auditar cada actualización de CV y perfil LinkedIn con hashes SHA-256 reproducibles",
                "priority_weight": 20,
            },
        ),
        (
            "ach-proj-rag-1",
            {
                "parent_type": "project",
                "parent_id": "proj-rag-eval",
                "action_text": "Creé métricas offline reproducibles para comparar chunking y rerankers antes de desplegar prompts",
                "metric_value": "+19% Recall@5",
                "impact_summary": "Adoptado como gate obligatorio de calidad en pipelines de CI de 3 equipos",
                "priority_weight": 20,
            },
        ),
    ]
    for aid, values in achievements_data:
        _upsert(session, Achievement, aid, values)
    session.flush()

    education_data = [
        (
            "edu-uchile-cs",
            {
                "profile_id": "primary",
                "institution": "Universidad de Chile",
                "degree": "Ingeniería Civil en Computación",
                "field_of_study": "Ciencias de la Computación y Sistemas Distribuidos",
                "start_date": "2013-03",
                "end_date": "2018-12",
                "thesis_title": "Optimización de consultas analíticas sobre series temporales particionadas",
                "honors": "Distinción Máxima",
            },
        ),
    ]
    for ed_id, values in education_data:
        _upsert(session, Education, ed_id, values)

    certifications_data = [
        (
            "cert-aws-saa",
            {
                "profile_id": "primary",
                "name": "AWS Certified Solutions Architect – Associate",
                "issuer": "Amazon Web Services",
                "issue_date": "2024-05",
                "expiry_date": "2027-05",
                "credential_id": "AWS-SAA-2024-8841",
                "credential_url": "https://aws.amazon.com/verification",
                "status": "active",
            },
        ),
        (
            "cert-dbt-ae",
            {
                "profile_id": "primary",
                "name": "dbt Analytics Engineering Certification",
                "issuer": "dbt Labs",
                "issue_date": "2023-11",
                "expiry_date": "2025-11",
                "credential_id": "DBT-AE-9021",
                "credential_url": "https://credentials.getdbt.com/example",
                "status": "active",
            },
        ),
    ]
    for cid, values in certifications_data:
        _upsert(session, Certification, cid, values)
    session.flush()

    item_skills_links = [
        ("achievement", "ach-andina-1", "skill-python"),
        ("achievement", "ach-andina-1", "skill-fastapi"),
        ("achievement", "ach-andina-1", "skill-dbt"),
        ("achievement", "ach-andina-1", "skill-sql"),
        ("achievement", "ach-andina-2", "skill-python"),
        ("achievement", "ach-andina-2", "skill-llm"),
        ("achievement", "ach-andina-2", "skill-pytorch"),
        ("achievement", "ach-andina-3", "skill-leadership"),
        ("achievement", "ach-nube-1", "skill-python"),
        ("achievement", "ach-nube-1", "skill-sql"),
        ("achievement", "ach-nube-2", "skill-aws"),
        ("achievement", "ach-nube-2", "skill-docker"),
        ("achievement", "ach-surdata-1", "skill-spark"),
        ("achievement", "ach-surdata-1", "skill-sql"),
        ("achievement", "ach-proj-career-1", "skill-python"),
        ("achievement", "ach-proj-career-1", "skill-fastapi"),
        ("achievement", "ach-proj-rag-1", "skill-python"),
        ("achievement", "ach-proj-rag-1", "skill-llm"),
        ("project", "proj-career-hub", "skill-python"),
        ("project", "proj-career-hub", "skill-fastapi"),
        ("project", "proj-career-hub", "skill-typescript"),
        ("project", "proj-career-hub", "skill-react"),
        ("project", "proj-rag-eval", "skill-python"),
        ("project", "proj-rag-eval", "skill-llm"),
        ("project", "proj-rag-eval", "skill-pytorch"),
        ("certification", "cert-aws-saa", "skill-aws"),
        ("certification", "cert-dbt-ae", "skill-dbt"),
        ("certification", "cert-dbt-ae", "skill-sql"),
    ]
    for item_type, item_id, skill_id in item_skills_links:
        existing_link = session.exec(
            select(ItemSkill).where(
                ItemSkill.item_type == item_type,
                ItemSkill.item_id == item_id,
                ItemSkill.skill_id == skill_id,
            )
        ).first()
        if existing_link is None:
            session.add(
                ItemSkill(
                    id=f"is-{item_type}-{item_id}-{skill_id}",
                    item_type=item_type,
                    item_id=item_id,
                    skill_id=skill_id,
                )
            )

    views_data = [
        (
            "view-default",
            {
                "slug": "default",
                "display_name": "General Full-Stack & Platform",
                "custom_headline": None,
                "custom_summary": None,
                "cv_template": "classic",
                "is_default": True,
            },
        ),
        (
            "view-data-ai",
            {
                "slug": "data-ai",
                "display_name": "Data & Applied AI Engineer",
                "custom_headline": "Lead Data & Applied AI Engineer | Python, RAG Systems, dbt, Spark",
                "custom_summary": (
                    "Especialista en plataformas de datos analíticos y sistemas LLM/RAG evaluables en producción, "
                    "combinando ingeniería de software rigurosa con métricas de calidad medibles."
                ),
                "cv_template": "sb2nov",
                "is_default": False,
            },
        ),
    ]
    for vid, values in views_data:
        _upsert(session, TargetView, vid, values)
    session.flush()

    selections_data = [
        # Default view
        ("view-default", "experience", "exp-andina-staff", 10, True),
        ("view-default", "experience", "exp-nube-senior", 20, True),
        ("view-default", "experience", "exp-surdata-eng", 30, True),
        ("view-default", "achievement", "ach-andina-1", 10, True),
        ("view-default", "achievement", "ach-andina-2", 20, True),
        ("view-default", "achievement", "ach-andina-3", 30, True),
        ("view-default", "achievement", "ach-nube-1", 40, True),
        ("view-default", "achievement", "ach-nube-2", 50, True),
        ("view-default", "achievement", "ach-surdata-1", 60, True),
        ("view-default", "project", "proj-career-hub", 10, True),
        ("view-default", "project", "proj-rag-eval", 20, True),
        ("view-default", "achievement", "ach-proj-career-1", 70, True),
        ("view-default", "achievement", "ach-proj-rag-1", 80, True),
        ("view-default", "education", "edu-uchile-cs", 10, True),
        ("view-default", "certification", "cert-aws-saa", 10, True),
        ("view-default", "certification", "cert-dbt-ae", 20, True),
        ("view-default", "skill", "skill-python", 10, True),
        ("view-default", "skill", "skill-fastapi", 20, True),
        ("view-default", "skill", "skill-typescript", 30, True),
        ("view-default", "skill", "skill-react", 40, True),
        ("view-default", "skill", "skill-sql", 50, True),
        ("view-default", "skill", "skill-aws", 60, True),
        ("view-default", "skill", "skill-docker", 70, True),
        ("view-default", "skill", "skill-llm", 80, True),
        # Data & AI target view
        ("view-data-ai", "experience", "exp-andina-staff", 10, True),
        ("view-data-ai", "experience", "exp-surdata-eng", 20, True),
        ("view-data-ai", "achievement", "ach-andina-2", 10, True),
        ("view-data-ai", "achievement", "ach-andina-1", 20, True),
        ("view-data-ai", "achievement", "ach-surdata-1", 30, True),
        ("view-data-ai", "project", "proj-rag-eval", 10, True),
        ("view-data-ai", "achievement", "ach-proj-rag-1", 40, True),
        ("view-data-ai", "education", "edu-uchile-cs", 10, True),
        ("view-data-ai", "certification", "cert-dbt-ae", 10, True),
        ("view-data-ai", "certification", "cert-aws-saa", 20, True),
        ("view-data-ai", "skill", "skill-python", 10, True),
        ("view-data-ai", "skill", "skill-llm", 20, True),
        ("view-data-ai", "skill", "skill-dbt", 30, True),
        ("view-data-ai", "skill", "skill-spark", 40, True),
        ("view-data-ai", "skill", "skill-sql", 50, True),
        ("view-data-ai", "skill", "skill-pytorch", 60, True),
    ]
    for view_id, item_type, item_id, sort_order, is_visible in selections_data:
        existing_sel = session.exec(
            select(ViewSelection).where(
                ViewSelection.view_id == view_id,
                ViewSelection.item_type == item_type,
                ViewSelection.item_id == item_id,
            )
        ).first()
        if existing_sel is None:
            session.add(
                ViewSelection(
                    id=f"vs-{view_id}-{item_type}-{item_id}",
                    view_id=view_id,
                    item_type=item_type,
                    item_id=item_id,
                    sort_order=sort_order,
                    is_visible=is_visible,
                )
            )
        else:
            existing_sel.sort_order = sort_order
            existing_sel.is_visible = is_visible
            session.add(existing_sel)

    session.commit()

    return {
        "experiences": len(experiences_data),
        "achievements": len(achievements_data),
        "projects": len(projects_data),
        "education": len(education_data),
        "certifications": len(certifications_data),
        "skills": len(skills_data),
        "views": len(views_data),
    }


def main() -> None:
    init_db(engine)
    with Session(engine) as session:
        counts = seed_database(session)
    print("Seed completado de forma idempotente:", counts)


if __name__ == "__main__":
    main()
