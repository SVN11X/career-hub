from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.config import Settings
from app.services.github_sync import (
    GitHubSyncError,
    NoChangesToPublishError,
    execute_publish,
)
from scripts.seed import seed_database


def test_github_atomic_commit_sequence_and_snapshot(
    db_session: Session,
    tmp_path: Path,
) -> None:
    seed_database(db_session)
    calls: list[tuple[str, str, dict | None]] = []
    blob_counter = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal blob_counter
        assert request.headers.get("Authorization") == "Bearer ghp_test_token"
        body = json.loads(request.content.decode("utf-8")) if request.content else None
        calls.append((request.method, request.url.path, body))

        if (
            request.method == "GET"
            and request.url.path == "/repos/acme/career-orchestrator/git/ref/heads/main"
        ):
            return httpx.Response(200, json={"object": {"sha": "base_commit_sha_111"}})
        if (
            request.method == "GET"
            and request.url.path
            == "/repos/acme/career-orchestrator/git/commits/base_commit_sha_111"
        ):
            return httpx.Response(200, json={"tree": {"sha": "base_tree_sha_222"}})
        if (
            request.method == "POST"
            and request.url.path == "/repos/acme/career-orchestrator/git/blobs"
        ):
            blob_counter += 1
            return httpx.Response(201, json={"sha": f"blob_sha_{blob_counter}"})
        if (
            request.method == "POST"
            and request.url.path == "/repos/acme/career-orchestrator/git/trees"
        ):
            assert body is not None
            assert body["base_tree"] == "base_tree_sha_222"
            paths = [entry["path"] for entry in body["tree"]]
            assert paths == ["data/profile.json", "outputs/linkedin_sync.md"]
            return httpx.Response(201, json={"sha": "new_tree_sha_333"})
        if (
            request.method == "POST"
            and request.url.path == "/repos/acme/career-orchestrator/git/commits"
        ):
            assert body is not None
            assert body["tree"] == "new_tree_sha_333"
            assert body["parents"] == ["base_commit_sha_111"]
            return httpx.Response(201, json={"sha": "new_commit_sha_444"})
        if (
            request.method == "PATCH"
            and request.url.path == "/repos/acme/career-orchestrator/git/refs/heads/main"
        ):
            assert body is not None
            assert body == {"sha": "new_commit_sha_444", "force": False}
            return httpx.Response(200, json={"object": {"sha": "new_commit_sha_444"}})

        raise AssertionError(f"Unexpected request: {request.method} {request.url}")

    transport = httpx.MockTransport(handler)
    settings = Settings(
        database_url=f"sqlite:///{(tmp_path / 'unused.db').as_posix()}",
        exports_dir=str(tmp_path / "exports"),
        github_token="ghp_test_token",
        orchestrator_repo="acme/career-orchestrator",
        orchestrator_branch="main",
    )

    with httpx.Client(base_url="https://api.github.com", transport=transport) as mock_client:
        outcome = execute_publish(
            db_session,
            mode="github",
            commit_message="chore: sync profile test",
            settings=settings,
            client=mock_client,
        )

    assert outcome.mode == "github"
    assert outcome.github_commit_sha == "new_commit_sha_444"
    assert outcome.snapshot.github_commit_sha == "new_commit_sha_444"
    assert outcome.snapshot.mode == "github"
    assert [c[0] for c in calls] == ["GET", "GET", "POST", "POST", "POST", "POST", "PATCH"]

    # Publishing again immediately without changes raises NoChangesToPublishError
    with pytest.raises(NoChangesToPublishError):
        execute_publish(db_session, mode="github", settings=settings)


@pytest.mark.parametrize(
    ("status_code", "expected_snippet"),
    [
        (401, "401"),
        (403, "403"),
        (404, "404"),
        (409, "409"),
        (500, "500"),
    ],
)
def test_github_sync_http_error_handling(
    db_session: Session,
    tmp_path: Path,
    status_code: int,
    expected_snippet: str,
) -> None:
    seed_database(db_session)

    def error_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json={"message": "GitHub failure"})

    settings = Settings(
        database_url=f"sqlite:///{(tmp_path / 'unused.db').as_posix()}",
        exports_dir=str(tmp_path / "exports"),
        github_token="ghp_test_token",
        orchestrator_repo="acme/career-orchestrator",
        orchestrator_branch="main",
    )

    with (
        httpx.Client(
            base_url="https://api.github.com",
            transport=httpx.MockTransport(error_handler),
        ) as mock_client,
        pytest.raises(GitHubSyncError) as exc_info,
    ):
        execute_publish(
            db_session,
            mode="github",
            settings=settings,
            client=mock_client,
        )

    assert exc_info.value.status_code == status_code
    assert expected_snippet in exc_info.value.message


def test_dry_run_via_api_writes_local_files_and_records_snapshot(
    api_client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    seed_database(db_session)

    # Preview endpoint works
    preview = api_client.get("/api/sync/preview")
    assert preview.status_code == 200
    assert preview.json()["contract"]["schema_version"] == "1.0.0"
    assert preview.json()["github_configured"] is False

    # Dry-Run publish writes files to exports dir
    pub = api_client.post("/api/sync/publish", json={"mode": "dry_run"})
    assert pub.status_code == 200
    body = pub.json()
    assert body["mode"] == "dry_run"
    assert body["github_commit_sha"] is None
    assert len(body["exported_files"]) == 2

    exports_root = test_settings.resolved_exports_dir
    profile_file = exports_root / "data" / "profile.json"
    linkedin_file = exports_root / "outputs" / "linkedin_sync.md"
    assert profile_file.exists()
    assert linkedin_file.exists()
    assert json.loads(profile_file.read_text(encoding="utf-8"))["schema_version"] == "1.0.0"

    # Second publish without changes returns 409 Conflict
    second = api_client.post("/api/sync/publish", json={"mode": "dry_run"})
    assert second.status_code == 409

    # Snapshots list contains our dry_run snapshot
    snaps = api_client.get("/api/sync/snapshots")
    assert snaps.status_code == 200
    assert len(snaps.json()) == 1
    assert snaps.json()[0]["mode"] == "dry_run"
