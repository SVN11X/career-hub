from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import httpx
from sqlmodel import Session

from app.config import Settings, get_settings
from app.models import PublishSnapshot, utc_now
from app.services.diff_engine import DiffResult, compute_diff_against_latest
from app.services.exporter import ExportBundle, compile_profile_contract


class GitHubSyncError(Exception):
    """Raised when GitHub API synchronization fails or is misconfigured."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class NoChangesToPublishError(Exception):
    """Raised when attempting to publish without changes and force=False."""


@dataclass(frozen=True)
class PublishOutcome:
    snapshot: PublishSnapshot
    mode: Literal["github", "dry_run"]
    github_commit_sha: str | None
    exported_files: list[str]
    diff: DiffResult


def _parse_repo(repo: str | None) -> tuple[str, str]:
    if not repo or "/" not in repo:
        raise GitHubSyncError(
            "ORCHESTRATOR_REPO debe configurarse con el formato 'owner/repo'.",
            status_code=400,
        )
    owner, name = repo.strip().split("/", 1)
    if not owner or not name or "/" in name:
        raise GitHubSyncError(
            "ORCHESTRATOR_REPO tiene un formato inválido. Usa 'owner/repo'.",
            status_code=400,
        )
    return owner, name


def _raise_for_github_error(response: httpx.Response, step: str) -> None:
    if response.is_success:
        return
    try:
        err_body = response.json()
        api_msg = err_body.get("message") or response.text
    except ValueError:
        api_msg = response.text

    status = response.status_code
    if status == 401:
        detail = f"Autenticación rechazada por GitHub en '{step}' (401): {api_msg}"
    elif status == 403:
        detail = (
            f"Permisos insuficientes en GitHub en '{step}' (403): {api_msg}. "
            "Verifica que el Fine-Grained PAT tenga 'Contents: Read and write'."
        )
    elif status == 404:
        detail = f"Repositorio o rama no encontrada en GitHub en '{step}' (404): {api_msg}"
    elif status in (409, 422):
        detail = f"Conflicto o validación en GitHub en '{step}' ({status}): {api_msg}"
    else:
        detail = f"Error HTTP {status} de GitHub en '{step}': {api_msg}"
    raise GitHubSyncError(detail, status_code=status)


def push_atomic_commit(
    *,
    files: dict[str, str],
    commit_message: str,
    settings: Settings,
    client: httpx.Client | None = None,
) -> str:
    """Push multiple files in a single atomic commit using the GitHub Git Data API."""
    if not settings.github_token:
        raise GitHubSyncError(
            "GITHUB_TOKEN no está configurado en el entorno (.env). Usa modo Dry-Run o configura tu PAT.",
            status_code=400,
        )
    owner, repo = _parse_repo(settings.orchestrator_repo)
    branch = settings.orchestrator_branch.strip() or "main"
    api_base = settings.github_api_base.rstrip("/")

    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {settings.github_token}",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    owns_client = client is None
    http_client = client or httpx.Client(base_url=api_base, headers=headers, timeout=30.0)

    try:
        # 1. GET ref -> base commit SHA
        ref_resp = http_client.get(
            f"/repos/{owner}/{repo}/git/ref/heads/{branch}",
            headers=headers,
        )
        _raise_for_github_error(ref_resp, "GET ref")
        base_commit_sha: str = ref_resp.json()["object"]["sha"]

        # 2. GET commit -> base tree SHA
        commit_resp = http_client.get(
            f"/repos/{owner}/{repo}/git/commits/{base_commit_sha}",
            headers=headers,
        )
        _raise_for_github_error(commit_resp, "GET commit")
        base_tree_sha: str = commit_resp.json()["tree"]["sha"]

        # 3. POST blobs for each file
        tree_entries: list[dict[str, str]] = []
        for repo_path, content in sorted(files.items()):
            blob_resp = http_client.post(
                f"/repos/{owner}/{repo}/git/blobs",
                headers=headers,
                json={"content": content, "encoding": "utf-8"},
            )
            _raise_for_github_error(blob_resp, f"POST blob ({repo_path})")
            blob_sha: str = blob_resp.json()["sha"]
            tree_entries.append(
                {
                    "path": repo_path,
                    "mode": "100644",
                    "type": "blob",
                    "sha": blob_sha,
                }
            )

        # 4. POST tree
        tree_resp = http_client.post(
            f"/repos/{owner}/{repo}/git/trees",
            headers=headers,
            json={"base_tree": base_tree_sha, "tree": tree_entries},
        )
        _raise_for_github_error(tree_resp, "POST tree")
        new_tree_sha: str = tree_resp.json()["sha"]

        # 5. POST commit
        new_commit_resp = http_client.post(
            f"/repos/{owner}/{repo}/git/commits",
            headers=headers,
            json={
                "message": commit_message,
                "tree": new_tree_sha,
                "parents": [base_commit_sha],
            },
        )
        _raise_for_github_error(new_commit_resp, "POST commit")
        new_commit_sha: str = new_commit_resp.json()["sha"]

        # 6. PATCH ref
        patch_resp = http_client.patch(
            f"/repos/{owner}/{repo}/git/refs/heads/{branch}",
            headers=headers,
            json={"sha": new_commit_sha, "force": False},
        )
        _raise_for_github_error(patch_resp, "PATCH ref")

        return new_commit_sha
    except httpx.TimeoutException as exc:
        raise GitHubSyncError(
            "Tiempo de espera agotado al comunicar con la API de GitHub.",
            status_code=504,
        ) from exc
    except httpx.HTTPError as exc:
        raise GitHubSyncError(
            f"Error de red al conectar con GitHub: {exc}",
            status_code=502,
        ) from exc
    finally:
        if owns_client:
            http_client.close()


def write_dry_run_exports(
    *,
    files: dict[str, str],
    exports_dir: Path,
) -> list[str]:
    """Write exported contract and LinkedIn sync markdown into local exports directory."""
    written: list[str] = []
    for rel_path, content in sorted(files.items()):
        target = exports_dir / rel_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8", newline="\n")
        written.append(str(target))
    return written


def execute_publish(
    session: Session,
    *,
    mode: Literal["github", "dry_run"],
    commit_message: str | None = None,
    force: bool = False,
    settings: Settings | None = None,
    client: httpx.Client | None = None,
) -> PublishOutcome:
    """Compile contract, diff against latest snapshot, publish (GitHub or Dry-Run), and persist snapshot."""
    cfg = settings or get_settings()
    bundle: ExportBundle = compile_profile_contract(session)
    diff: DiffResult = compute_diff_against_latest(session, bundle)

    if not diff.has_changes and not force:
        raise NoChangesToPublishError(
            "No hay cambios pendientes desde el último snapshot publicado."
        )

    files = {
        "data/profile.json": bundle.payload_json,
        "outputs/linkedin_sync.md": diff.linkedin_sync_md,
    }
    short_hash = bundle.payload_hash[:8]
    effective_message = (
        commit_message.strip()
        if commit_message and commit_message.strip()
        else f"chore(career-hub): sync profile contract {short_hash}"
    )

    github_commit_sha: str | None = None
    exported_files: list[str] = []

    if mode == "dry_run":
        exported_files = write_dry_run_exports(
            files=files,
            exports_dir=cfg.resolved_exports_dir,
        )
    elif mode == "github":
        github_commit_sha = push_atomic_commit(
            files=files,
            commit_message=effective_message,
            settings=cfg,
            client=client,
        )
    else:
        raise GitHubSyncError(f"Modo de publicación no soportado: {mode}", status_code=400)

    snapshot = PublishSnapshot(
        schema_version=bundle.contract.schema_version,
        payload_hash=bundle.payload_hash,
        payload_json=bundle.payload_json,
        diff_summary_md=diff.linkedin_sync_md,
        github_commit_sha=github_commit_sha,
        mode=mode,
        published_at=utc_now(),
    )
    session.add(snapshot)
    session.commit()
    session.refresh(snapshot)

    return PublishOutcome(
        snapshot=snapshot,
        mode=mode,
        github_commit_sha=github_commit_sha,
        exported_files=exported_files,
        diff=diff,
    )
