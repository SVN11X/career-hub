from __future__ import annotations

import time
from collections.abc import Iterator
from typing import Any
from urllib.parse import parse_qs, urlparse

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app import auth
from app.config import Settings, get_settings
from app.main import create_app

OWNER = "owner@example.com"
SECRET = "s" * 40
HOSTED: dict[str, Any] = {
    "hosted": True,
    "public_url": "https://hub.example.com",
    "google_client_id": "client-id",
    "google_client_secret": "client-secret",
    "allowed_email": "Owner@Example.com",
    "session_secret": SECRET,
}


@pytest.fixture
def client() -> Iterator[TestClient]:
    settings = Settings(**HOSTED)
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app, base_url="https://hub.example.com", follow_redirects=False) as client:
        yield client


def _session(email: str = OWNER, secret: str = SECRET, use: str = "session", age: int = 60) -> str:
    return jwt.encode({"sub": email, "aud": use, "exp": int(time.time()) + age}, secret, "HS256")


def test_every_api_route_is_closed_without_a_session(client: TestClient) -> None:
    paths = client.app.openapi()["paths"]
    checked = 0
    for path, methods in paths.items():
        if path in auth.PUBLIC_API:
            continue
        for method in methods:
            assert client.request(method, path.replace("{", "").replace("}", "")).status_code == 401
            checked += 1
    assert checked > 30


def test_docs_are_not_published(client: TestClient) -> None:
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert "swagger" not in client.get(path).text.lower()
        assert '"paths"' not in client.get(path).text


@pytest.mark.parametrize(
    "token",
    [
        _session(email="other@example.com"),
        _session(secret="x" * 40),
        _session(use="login"),
        _session(age=-60),
        jwt.encode({"sub": OWNER, "aud": "session", "exp": 9999999999}, None, "none"),
        "garbage",
    ],
)
def test_bad_sessions_are_refused(client: TestClient, token: str) -> None:
    client.cookies.set(auth.SESSION_COOKIE, token)
    assert client.get("/api/openings").status_code == 401
    assert client.get("/api/session").json() == {"hosted": True, "email": None}


def test_owner_session_opens_the_api(client: TestClient) -> None:
    client.cookies.set(auth.SESSION_COOKIE, _session())
    assert client.get("/api/session").json() == {"hosted": True, "email": OWNER}
    response = client.get("/api/openings")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"


def _start(client: TestClient) -> dict[str, str]:
    response = client.get("/auth/login")
    query = parse_qs(urlparse(response.headers["location"]).query)
    assert query["redirect_uri"] == ["https://hub.example.com/auth/callback"]
    # Anyone can open this route, so it must not name the owner.
    assert OWNER not in str(query) + response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=lax" in cookie
    return {name: values[0] for name, values in query.items()}


def _google(monkeypatch: pytest.MonkeyPatch, nonce: str, **changes: Any) -> None:
    """Answer the code exchange with a token signed by a key made for the test."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": "client-id",
        "iat": now,
        "exp": now + 600,
        "email": OWNER,
        "email_verified": True,
        "nonce": nonce,
    } | changes

    class Keys:
        def get_signing_key_from_jwt(self, token: str) -> Any:
            return type("Key", (), {"key": key.public_key()})

    def post(url: str, **kwargs: Any) -> httpx.Response:
        assert kwargs["data"]["code_verifier"]
        body = {"id_token": jwt.encode(claims, key, "RS256")}
        return httpx.Response(200, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(auth, "_google_keys", Keys)
    monkeypatch.setattr(auth.httpx, "post", post)


def test_owner_signs_in_and_out(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    query = _start(client)
    _google(monkeypatch, query["nonce"])
    response = client.get("/auth/callback", params={"state": query["state"], "code": "c"})
    assert response.headers["location"] == "/"
    assert client.get("/api/session").json()["email"] == OWNER
    assert client.post("/auth/logout").status_code == 204
    assert client.get("/api/session").json()["email"] is None


@pytest.mark.parametrize(
    "changes",
    [
        {"email": "other@example.com"},
        {"email_verified": False},
        {"aud": "another-client"},
        {"iss": "https://evil.example.com"},
        {"exp": 1},
        {"nonce": "another"},
    ],
)
def test_other_identities_are_refused(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, changes: dict[str, Any]
) -> None:
    query = _start(client)
    _google(monkeypatch, **({"nonce": query["nonce"]} | changes))
    response = client.get("/auth/callback", params={"state": query["state"], "code": "c"})
    assert response.headers["location"] == "/?login=rechazado"
    assert client.get("/api/session").json()["email"] is None


def test_callback_needs_the_state_of_this_browser(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    query = _start(client)
    _google(monkeypatch, query["nonce"])
    for params in ({"state": "other", "code": "c"}, {"code": "c"}, {"state": query["state"]}):
        response = client.get("/auth/callback", params=params)
        assert response.headers["location"] == "/?login=rechazado"


@pytest.mark.parametrize(
    "change",
    [
        {"google_client_id": ""},
        {"google_client_secret": ""},
        {"allowed_email": " "},
        {"session_secret": "short"},
        {"public_url": "http://hub.example.com"},
    ],
)
def test_hosted_app_does_not_start_half_configured(change: dict[str, Any]) -> None:
    with pytest.raises(RuntimeError, match="HOSTED=true also needs"):
        create_app(Settings(**(HOSTED | change)))


def test_render_address_is_used_when_there_is_no_other() -> None:
    settings = Settings(public_url="", render_external_url="https://hub.onrender.com")
    assert settings.site_url == "https://hub.onrender.com"


def test_local_app_has_no_login(api_client: TestClient) -> None:
    assert api_client.get("/api/session").json() == {"hosted": False, "email": None}
    assert api_client.get("/api/profile").status_code == 200


def test_local_export_is_refused_when_hosted(client: TestClient) -> None:
    client.cookies.set(auth.SESSION_COOKIE, _session())
    response = client.post("/api/sync/publish", json={"mode": "dry_run"})
    assert response.status_code == 409
