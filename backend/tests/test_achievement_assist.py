from __future__ import annotations

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.services.achievement_assist import AssistError, request_wording

ACTION = "Rediseñé el pipeline de ingestión con FastAPI"
METRIC = "-58% latencia p95"
IMPACT = "Bajó el tiempo de 4.2s a 1.7s"
URL = "http://127.0.0.1:11434"


def _call(handler, base_url: str = URL):
    return request_wording(
        base_url=base_url,
        model="qwen3.5:4b",
        action_text=ACTION,
        metric_value=METRIC,
        impact_summary=IMPACT,
        transport=httpx.MockTransport(handler),
    )


def _answer(text: str):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"response": text})

    return handler


def test_success_cleans_quotes_and_bullet_marks() -> None:
    result = _call(_answer('- "Logré bajar la latencia p95 un 58%, rediseñando el pipeline"\n'))
    assert result == "Logré bajar la latencia p95 un 58%, rediseñando el pipeline"


def test_request_is_deterministic_and_non_streaming() -> None:
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"response": "Rediseñé el pipeline"})

    _call(handler)
    assert seen["url"] == f"{URL}/api/generate"
    assert seen["body"]["stream"] is False
    assert seen["body"]["options"]["temperature"] == 0
    assert "seed" in seen["body"]["options"]
    assert ACTION in seen["body"]["prompt"]


def test_number_guard_discards_new_numbers() -> None:
    with pytest.raises(AssistError) as info:
        _call(_answer("Logré bajar la latencia un 58% en 12 equipos"))
    assert info.value.status_code == 422
    assert "12" in info.value.message


def test_decimal_comma_matches_decimal_point() -> None:
    result = _call(_answer("Bajé el tiempo de 4,2s a 1,7s"))
    assert result.startswith("Bajé")


def test_ollama_down() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    with pytest.raises(AssistError) as info:
        _call(handler)
    assert info.value.status_code == 503
    assert info.value.message == f"No encuentro Ollama en {URL}. Inícialo con ollama serve."


def test_model_missing() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "model not found"})

    with pytest.raises(AssistError) as info:
        _call(handler)
    assert "ollama pull qwen3.5:4b" in info.value.message


def test_timeout() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow")

    with pytest.raises(AssistError) as info:
        _call(handler)
    assert info.value.status_code == 504


@pytest.mark.parametrize(
    "base_url",
    ["http://example.com:11434", "http://192.168.1.20:11434", "https://api.openai.com"],
)
def test_non_loopback_url_is_refused_without_a_request(base_url: str) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("no request may be sent")

    with pytest.raises(AssistError) as info:
        _call(handler, base_url=base_url)
    assert info.value.status_code == 400


@pytest.mark.parametrize("base_url", ["http://localhost:11434", "http://[::1]:11434"])
def test_loopback_hosts_are_accepted(base_url: str) -> None:
    assert _call(_answer("Rediseñé el pipeline"), base_url=base_url)


def test_endpoint_returns_suggestion_and_model(
    api_client: TestClient, test_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake(**kwargs: object) -> str:
        return "Rediseñé el pipeline"

    monkeypatch.setattr("app.api.assist.request_wording", fake)
    response = api_client.post("/api/assist/achievement-wording", json={"action_text": ACTION})
    assert response.status_code == 200
    assert response.json() == {"suggestion": "Rediseñé el pipeline", "model": "qwen3.5:4b"}


def test_endpoint_shows_ollama_down_message(api_client: TestClient) -> None:
    api_client.app.dependency_overrides[get_settings] = lambda: Settings(
        ollama_base_url="http://127.0.0.1:1"
    )
    response = api_client.post("/api/assist/achievement-wording", json={"action_text": ACTION})
    assert response.status_code == 503
    assert "ollama serve" in response.json()["detail"]


def test_endpoint_refuses_blank_action(api_client: TestClient) -> None:
    response = api_client.post("/api/assist/achievement-wording", json={"action_text": "  "})
    assert response.status_code == 422
