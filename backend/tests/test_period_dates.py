from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

EXPERIENCE = {"company": "Acme", "role_title": "Engineer", "start_date": "2024-01"}
EDUCATION = {
    "institution": "Universidad",
    "degree": "Ingeniería",
    "field_of_study": "Datos",
    "start_date": "2014-03",
}
CERTIFICATION = {"name": "DP-700", "issuer": "Microsoft", "issue_date": "2026-01"}

DATE_FIELDS = [
    ("/api/experiences", EXPERIENCE, "start_date"),
    ("/api/experiences", EXPERIENCE, "end_date"),
    ("/api/education", EDUCATION, "start_date"),
    ("/api/education", EDUCATION, "end_date"),
    ("/api/certifications", CERTIFICATION, "issue_date"),
    ("/api/certifications", CERTIFICATION, "expiry_date"),
]


@pytest.mark.parametrize(("url", "body", "field"), DATE_FIELDS)
@pytest.mark.parametrize("value", ["julio 2024", "2024-13", "2024-7", "07-2024", "2024-07-32"])
def test_wrong_period_date_is_rejected(
    api_client: TestClient, url: str, body: dict, field: str, value: str
) -> None:
    created = api_client.post(url, json=body)
    assert created.status_code == 201, created.text

    for response in (
        api_client.post(url, json={**body, field: value}),
        api_client.put(f"{url}/{created.json()['id']}", json={**body, field: value}),
    ):
        assert response.status_code == 422
        # The app shows the detail as it comes, so it must be a sentence.
        assert "AAAA-MM" in response.json()["detail"]

    assert api_client.get(url).json() == [created.json()]


@pytest.mark.parametrize(("url", "body", "field"), DATE_FIELDS)
@pytest.mark.parametrize("value", ["2016", "2024-07", "2024-07-31", " 2024-07 "])
def test_period_date_is_stored_without_spaces(
    api_client: TestClient, url: str, body: dict, field: str, value: str
) -> None:
    created = api_client.post(url, json={**body, field: value})
    assert created.status_code == 201, created.text
    assert created.json()[field] == value.strip()


@pytest.mark.parametrize(
    ("url", "body", "field"), [f for f in DATE_FIELDS if f[2] in ("start_date", "issue_date")]
)
def test_required_date_cannot_be_only_spaces(
    api_client: TestClient, url: str, body: dict, field: str
) -> None:
    assert api_client.post(url, json={**body, field: "    "}).status_code == 422


@pytest.mark.parametrize(
    ("url", "body", "field"), [f for f in DATE_FIELDS if f[2] in ("end_date", "expiry_date")]
)
def test_empty_optional_date_is_stored_as_none(
    api_client: TestClient, url: str, body: dict, field: str
) -> None:
    assert api_client.post(url, json={**body, field: ""}).json()[field] is None
