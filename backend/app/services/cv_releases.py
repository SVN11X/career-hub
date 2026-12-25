"""Read the CVs that cv-generator leaves in the latest release of its private repository."""

from __future__ import annotations

from typing import Any

import httpx

from app.config import Settings


class CvReleaseError(Exception):
    """The CVs cannot be read. The message is shown to the owner."""

    def __init__(self, message: str, *, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _get(client: httpx.Client, path: str, accept: str) -> httpx.Response:
    try:
        # GitHub answers a file with a redirect to its storage. httpx drops the token there.
        response = client.get(path, headers={"Accept": accept}, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise CvReleaseError("No se pudo conectar con GitHub para leer los CV.") from exc
    if response.status_code in (401, 403):
        raise CvReleaseError(
            "GitHub rechazó CV_READ_TOKEN. Revisa que no haya vencido y que tenga "
            "'Contents: Read-only' en el repositorio de los CV."
        )
    if response.status_code == 404:
        raise CvReleaseError(
            "GitHub no encontró los CV. Revisa que CV_READ_TOKEN incluya el repositorio "
            "de los CV, o publica para generarlos."
        )
    if not response.is_success:
        raise CvReleaseError(f"GitHub respondió con un error ({response.status_code}).")
    return response


def _client(settings: Settings, transport: httpx.BaseTransport | None) -> httpx.Client:
    token = settings.cv_read_token.get_secret_value().strip()
    if not token:
        raise CvReleaseError(
            "Falta CV_READ_TOKEN en la configuración del servidor. Los pasos están en "
            "docs/cloud-setup.md.",
            status_code=503,
        )
    return httpx.Client(
        base_url=f"{settings.github_api_base.rstrip('/')}/repos/{settings.cv_repo}",
        headers={"Authorization": f"Bearer {token}", "X-GitHub-Api-Version": "2022-11-28"},
        timeout=30.0,
        transport=transport,
    )


def read_manifest(
    settings: Settings, transport: httpx.BaseTransport | None = None
) -> dict[str, Any]:
    """Return the manifest of the latest CVs, with `<asset id>/<name>` in place of each file."""
    with _client(settings, transport) as client:
        release = _get(client, "/releases/tags/latest", "application/vnd.github+json").json()
        ids = {asset["name"]: asset["id"] for asset in release["assets"]}
        if "manifest.json" not in ids:
            raise CvReleaseError("La última publicación de los CV no trae su lista.")
        manifest = _get(
            client, f"/releases/assets/{ids['manifest.json']}", "application/octet-stream"
        ).json()

    def address(name: str | None) -> str | None:
        return f"{ids[name]}/{name}" if name in ids else None

    def with_addresses(cv: dict[str, Any]) -> dict[str, Any]:
        return {
            **cv,
            "pdf": address(cv.get("pdf")),
            "latex": address(cv.get("latex")),
            "pngs": [path for name in cv.get("pngs", []) if (path := address(name))],
            "variants": [with_addresses(variant) for variant in cv.get("variants", [])],
        }

    return {
        "generated_at": manifest["generated_at"],
        "artifacts": [with_addresses(cv) for cv in manifest["artifacts"]],
    }


def read_file(
    settings: Settings, asset_id: int, transport: httpx.BaseTransport | None = None
) -> bytes:
    """Return one file of the release."""
    with _client(settings, transport) as client:
        return _get(client, f"/releases/assets/{asset_id}", "application/octet-stream").content
