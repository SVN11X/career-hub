"""Suggest clearer wording for one achievement with a local Ollama model.

The request never leaves the machine: the base URL must be a loopback host.
The answer is checked before it is returned, because a small model may add
numbers that the owner never wrote.
"""

from __future__ import annotations

import re
from urllib.parse import urlparse

import httpx

LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}
REQUEST_TIMEOUT_SECONDS = 120.0
SEED = 7
NUMBER_PATTERN = re.compile(r"\d+(?:[.,]\d+)?")
BULLET_MARKS = "-*•–— \t"
QUOTE_MARKS = "\"'“”‘’«»`"

PROMPT_TEMPLATE = """Eres un editor de currículums. Reescribe el logro de abajo como UN solo bullet en español.

Reglas:
- Empieza con un verbo de acción fuerte en pasado.
- Conserva todos los hechos del texto original.
- No agregues ningún número, nombre, herramienta ni afirmación que no esté en el texto original.
- Si el texto tiene los datos, usa la forma "logré X, medido por Y, haciendo Z".
- Responde solo con el bullet, sin comillas, sin viñetas y sin explicaciones.

Acción: {action_text}
Métrica: {metric_value}
Impacto: {impact_summary}
"""


class AssistError(Exception):
    """An error the owner can act on. The message is shown as is."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def ensure_loopback(base_url: str) -> None:
    """Refuse a base URL whose host is not on this machine."""
    host = (urlparse(base_url).hostname or "").lower()
    if host not in LOOPBACK_HOSTS:
        raise AssistError(
            400,
            f"La dirección de Ollama ({base_url}) no es local. Usa localhost, "
            "127.0.0.1 o ::1 para que tus datos no salgan de esta máquina.",
        )


def build_prompt(action_text: str, metric_value: str | None, impact_summary: str | None) -> str:
    return PROMPT_TEMPLATE.format(
        action_text=action_text.strip(),
        metric_value=(metric_value or "").strip() or "(sin métrica)",
        impact_summary=(impact_summary or "").strip() or "(sin impacto)",
    )


def _numbers(text: str) -> set[str]:
    return {match.replace(",", ".") for match in NUMBER_PATTERN.findall(text)}


def clean_suggestion(raw: str) -> str:
    text = raw.strip().splitlines()[0] if raw.strip() else ""
    text = text.strip(BULLET_MARKS)
    text = text.strip(QUOTE_MARKS)
    return text.strip()


def request_wording(
    *,
    base_url: str,
    model: str,
    action_text: str,
    metric_value: str | None,
    impact_summary: str | None,
    transport: httpx.BaseTransport | None = None,
) -> str:
    """Return one suggested bullet, or raise AssistError with the next step."""
    ensure_loopback(base_url)
    prompt = build_prompt(action_text, metric_value, impact_summary)
    url = f"{base_url.rstrip('/')}/api/generate"
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "options": {"temperature": 0, "seed": SEED, "num_predict": 200},
    }
    try:
        with httpx.Client(timeout=REQUEST_TIMEOUT_SECONDS, transport=transport) as client:
            response = client.post(url, json=payload)
    except httpx.ConnectError as exc:
        raise AssistError(
            503, f"No encuentro Ollama en {base_url}. Inícialo con ollama serve."
        ) from exc
    except httpx.TimeoutException as exc:
        raise AssistError(
            504,
            f"El modelo {model} tardó más de {int(REQUEST_TIMEOUT_SECONDS)} segundos. "
            "Inténtalo de nuevo o usa un modelo más pequeño.",
        ) from exc
    except httpx.HTTPError as exc:
        raise AssistError(502, f"No pude hablar con Ollama en {base_url}: {exc}") from exc

    if response.status_code == 404:
        raise AssistError(
            424,
            f"El modelo {model} no está instalado. Instálalo con ollama pull {model}.",
        )
    if response.status_code != 200:
        raise AssistError(502, f"Ollama respondió con el error HTTP {response.status_code}.")

    try:
        raw = str(response.json().get("response", ""))
    except ValueError as exc:
        raise AssistError(502, "Ollama devolvió una respuesta que no pude leer.") from exc

    suggestion = clean_suggestion(raw)
    if not suggestion:
        raise AssistError(502, "El modelo no devolvió ninguna sugerencia. Inténtalo de nuevo.")

    source_numbers = _numbers(" ".join(filter(None, [action_text, metric_value, impact_summary])))
    extra = sorted(_numbers(suggestion) - source_numbers)
    if extra:
        raise AssistError(
            422,
            "Descarté la sugerencia porque agregó números que no están en tu texto "
            f"({', '.join(extra)}). Inténtalo de nuevo o edita el texto a mano.",
        )
    return suggestion
