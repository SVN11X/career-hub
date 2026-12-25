from __future__ import annotations

import mimetypes

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import (
    assist,
    certifications,
    cvs,
    education,
    experiences,
    imports,
    openings,
    profile,
    projects,
    skills,
    sync,
    views,
)
from app.auth import install_login
from app.config import REPO_ROOT, Settings, get_settings

# Ensure standard web MIME types on Windows regardless of local registry overrides.
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("application/manifest+json", ".webmanifest")

FRONTEND_DIST_DIR = REPO_ROOT / "frontend" / "dist"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(
        title="career-hub API",
        version="1.0.0",
        description="Local-first Single Source of Truth API for career profiles, CV target views, and deterministic JSON sync.",
        openapi_url=None if settings.hosted else "/openapi.json",
    )
    install_login(app, settings)

    # The hosted page and its API share one address, so no other site may call it.
    if not settings.hosted:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    app.include_router(profile.router)
    app.include_router(experiences.router)
    app.include_router(projects.router)
    app.include_router(education.router)
    app.include_router(certifications.router)
    app.include_router(skills.router)
    app.include_router(imports.router)
    app.include_router(views.router)
    app.include_router(sync.router)
    app.include_router(assist.router)
    app.include_router(openings.router)
    app.include_router(cvs.router)

    @app.get("/api/health", tags=["health"])
    def healthcheck() -> dict[str, str]:
        return {"status": "ok", "service": "career-hub"}

    # Single-process local app mode (Option A): serve built frontend from FastAPI.
    index_file = FRONTEND_DIST_DIR / "index.html"
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if index_file.is_file():
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        no_cache_headers = {"Cache-Control": "no-store, no-cache, must-revalidate"}

        @app.get("/", include_in_schema=False)
        def serve_index() -> FileResponse:
            return FileResponse(index_file, headers=no_cache_headers)

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith(("api/", "auth/", "docs", "redoc", "openapi.json")):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (FRONTEND_DIST_DIR / full_path).resolve()
            if candidate.is_file() and FRONTEND_DIST_DIR.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(index_file, headers=no_cache_headers)

    return app


app = create_app()
