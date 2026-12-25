from __future__ import annotations

from collections.abc import Iterator

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.services.cv_releases import CvReleaseError, read_file, read_manifest

SETTINGS = Settings(cv_read_token="read-token", cv_repo="acme/cvs")
RELEASE = {
    "assets": [
        {"id": 1, "name": "manifest.json"},
        {"id": 2, "name": "CV_default.pdf"},
        {"id": 3, "name": "CV_default_1.png"},
        {"id": 4, "name": "CV_default_harvard.pdf"},
    ]
}
MANIFEST = {
    "generated_at": "2026-12-25T00:00:00+00:00",
    "artifacts": [
        {
            "view_slug": "default",
            "pdf": "CV_default.pdf",
            "latex": "CV_default.tex",
            "pngs": ["CV_default_1.png"],
            "variants": [{"view_slug": "default", "pdf": "CV_default_harvard.pdf", "pngs": []}],
        }
    ],
}


def _github(request: httpx.Request) -> httpx.Response:
    if request.url.host == "storage.example.com":
        assert "Authorization" not in request.headers
        return httpx.Response(200, content=b"%PDF-1.7")
    assert request.headers["Authorization"] == "Bearer read-token"
    path = request.url.path.removeprefix("/repos/acme/cvs/releases")
    if path == "/tags/latest":
        return httpx.Response(200, json=RELEASE)
    assert request.headers["Accept"] == "application/octet-stream"
    if path == "/assets/1":
        return httpx.Response(200, json=MANIFEST)
    if path == "/assets/2":
        return httpx.Response(302, headers={"Location": "https://storage.example.com/cv"})
    return httpx.Response(404)


def test_the_manifest_gives_the_address_of_each_file_that_exists() -> None:
    cv = read_manifest(SETTINGS, httpx.MockTransport(_github))["artifacts"][0]
    assert cv["pdf"] == "2/CV_default.pdf"
    assert cv["pngs"] == ["3/CV_default_1.png"]
    assert cv["latex"] is None
    assert cv["variants"][0]["pdf"] == "4/CV_default_harvard.pdf"


def test_the_token_does_not_leave_github() -> None:
    assert read_file(SETTINGS, 2, httpx.MockTransport(_github)) == b"%PDF-1.7"


def _offline(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("offline", request=request)


@pytest.mark.parametrize(
    ("handler", "expected"),
    [
        (lambda _: httpx.Response(401), "CV_READ_TOKEN"),
        (lambda _: httpx.Response(404), "publica"),
        (lambda _: httpx.Response(500), "500"),
        (_offline, "conectar"),
    ],
)
def test_a_github_failure_is_never_a_401(handler: object, expected: str) -> None:
    """A 401 would tell the app that the owner's session ended."""
    with pytest.raises(CvReleaseError, match=expected) as error:
        read_manifest(SETTINGS, httpx.MockTransport(handler))
    assert error.value.status_code == 502


@pytest.fixture
def client() -> Iterator[TestClient]:
    app = create_app(Settings(hosted=False))
    app.dependency_overrides[get_settings] = lambda: Settings(cv_read_token="")
    with TestClient(app) as client:
        yield client


def test_without_a_token_the_app_says_what_is_missing(client: TestClient) -> None:
    response = client.get("/api/cvs")
    assert response.status_code == 503
    assert "CV_READ_TOKEN" in response.json()["detail"]


def test_a_file_has_its_type_and_other_types_are_refused(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("app.api.cvs.read_file", lambda *_: b"%PDF-1.7")
    response = client.get("/api/cvs/files/2/CV_default.pdf")
    assert response.content == b"%PDF-1.7"
    assert response.headers["content-type"] == "application/pdf"
    assert client.get("/api/cvs/files/2/page.html").status_code == 404
