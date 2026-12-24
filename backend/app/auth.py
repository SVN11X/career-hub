"""Google login for the server that is reachable from the internet.

The local app listens only on this computer and has no login. With HOSTED=true every API route
is closed except the ones in PUBLIC_API, and only one Google account gets in.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time
from collections.abc import Awaitable, Callable
from functools import lru_cache
from typing import Any
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, RedirectResponse, Response

from app.config import Settings

PUBLIC_API = frozenset({"/api/health", "/api/session"})
SESSION_COOKIE = "__Host-session"
LOGIN_COOKIE = "__Host-login"
SESSION_SECONDS = 30 * 24 * 3600
LOGIN_SECONDS = 600
MIN_SECRET_LENGTH = 32

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = ["https://accounts.google.com", "accounts.google.com"]


class LoginError(Exception):
    """Google did not confirm who is signing in."""


def install_login(app: FastAPI, settings: Settings) -> None:
    """Add the session route, and close the API when the app is hosted."""
    if not settings.hosted:

        @app.get("/api/session", tags=["session"])
        def local_session() -> dict[str, Any]:
            return {"hosted": False, "email": None}

        return

    _require_complete(settings)
    owner = settings.allowed_email.strip().lower()
    secret = settings.session_secret.get_secret_value()
    redirect_uri = settings.public_url.rstrip("/") + "/auth/callback"

    def signed_in(request: Request) -> bool:
        claims = _read_token(request.cookies.get(SESSION_COOKIE), secret, "session")
        return claims is not None and hmac.compare_digest(str(claims.get("sub")), owner)

    @app.middleware("http")
    async def close_api(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        path = request.url.path
        if path.startswith("/api") and path not in PUBLIC_API and not signed_in(request):
            return JSONResponse({"detail": "Inicia sesión para continuar."}, status_code=401)
        response = await call_next(request)
        if path.startswith(("/api", "/auth")):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    @app.get("/api/session", tags=["session"])
    def session(request: Request) -> dict[str, Any]:
        return {"hosted": True, "email": owner if signed_in(request) else None}

    @app.get("/auth/login", include_in_schema=False)
    def login() -> RedirectResponse:
        state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
        digest = hashlib.sha256(verifier.encode()).digest()
        query = urlencode(
            {
                "client_id": settings.google_client_id,
                "redirect_uri": redirect_uri,
                "response_type": "code",
                "scope": "openid email",
                "state": state,
                "nonce": nonce,
                "code_challenge": base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
                "code_challenge_method": "S256",
                "login_hint": owner,
            }
        )
        response = RedirectResponse(f"{AUTHORIZE_URL}?{query}", status_code=303)
        claims = {"state": state, "nonce": nonce, "verifier": verifier}
        _set_cookie(response, LOGIN_COOKIE, claims, secret, "login", LOGIN_SECONDS)
        return response

    @app.get("/auth/callback", include_in_schema=False)
    async def callback(request: Request, state: str = "", code: str = "") -> RedirectResponse:
        started = _read_token(request.cookies.get(LOGIN_COOKIE), secret, "login")
        email = ""
        if started and code and hmac.compare_digest(started["state"].encode(), state.encode()):
            try:
                email = await run_in_threadpool(
                    confirm_email,
                    settings,
                    code,
                    started["verifier"],
                    started["nonce"],
                    redirect_uri,
                )
            except LoginError:
                email = ""
        accepted = hmac.compare_digest(email.encode(), owner.encode())
        response = RedirectResponse("/" if accepted else "/?login=rechazado", status_code=303)
        if accepted:
            claims = {"sub": owner}
            _set_cookie(response, SESSION_COOKIE, claims, secret, "session", SESSION_SECONDS)
        response.delete_cookie(LOGIN_COOKIE, secure=True, httponly=True, samesite="lax")
        return response

    @app.post("/auth/logout", include_in_schema=False, status_code=204)
    def logout() -> Response:
        response = Response(status_code=204)
        response.delete_cookie(SESSION_COOKIE, secure=True, httponly=True, samesite="lax")
        return response


def confirm_email(
    settings: Settings, code: str, verifier: str, nonce: str, redirect_uri: str
) -> str:
    """Exchange the code with Google and return the verified email of the account."""
    try:
        answer = httpx.post(
            TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret.get_secret_value(),
                "code": code,
                "code_verifier": verifier,
                "grant_type": "authorization_code",
                "redirect_uri": redirect_uri,
            },
            timeout=15,
        )
        answer.raise_for_status()
        claims = verify_id_token(answer.json()["id_token"], settings.google_client_id)
    except (httpx.HTTPError, jwt.PyJWTError, KeyError, ValueError) as exc:
        raise LoginError(type(exc).__name__) from None
    if claims.get("nonce") != nonce or claims.get("email_verified") is not True:
        raise LoginError("claims")
    return str(claims.get("email", "")).lower()


def verify_id_token(token: str, client_id: str) -> dict[str, Any]:
    key = _google_keys().get_signing_key_from_jwt(token).key
    return jwt.decode(
        token,
        key,
        algorithms=["RS256"],
        audience=client_id,
        issuer=ISSUERS,
        leeway=30,
        options={"require": ["exp", "iat", "aud", "iss"]},
    )


@lru_cache
def _google_keys() -> jwt.PyJWKClient:
    return jwt.PyJWKClient(KEYS_URL)


def _require_complete(settings: Settings) -> None:
    missing = [
        name
        for name, value in (
            ("GOOGLE_CLIENT_ID", settings.google_client_id),
            ("GOOGLE_CLIENT_SECRET", settings.google_client_secret.get_secret_value()),
            ("ALLOWED_EMAIL", settings.allowed_email),
        )
        if not value.strip()
    ]
    if not settings.public_url.startswith("https://"):
        missing.append("PUBLIC_URL (https)")
    if len(settings.session_secret.get_secret_value()) < MIN_SECRET_LENGTH:
        missing.append(f"SESSION_SECRET ({MIN_SECRET_LENGTH} characters or more)")
    if missing:
        raise RuntimeError("HOSTED=true also needs: " + ", ".join(missing))


def _set_cookie(
    response: Response, name: str, claims: dict[str, Any], secret: str, use: str, seconds: int
) -> None:
    expires = int(time.time()) + seconds
    token = jwt.encode({**claims, "aud": use, "exp": expires}, secret, "HS256")
    response.set_cookie(name, token, max_age=seconds, secure=True, httponly=True, samesite="lax")


def _read_token(token: str | None, secret: str, use: str) -> dict[str, Any] | None:
    if not token:
        return None
    try:
        return jwt.decode(
            token, secret, algorithms=["HS256"], audience=use, options={"require": ["exp", "aud"]}
        )
    except jwt.PyJWTError:
        return None
