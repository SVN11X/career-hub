from __future__ import annotations

import base64
import csv
import io
import zipfile

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.models import Achievement, Certification, Education, Experience, Profile, Skill
from app.services.linkedin_import import (
    ParsedDate,
    collect_csvs,
    parse_date,
    parse_export,
    read_rows,
)

POSITIONS = (
    "Company Name,Title,Description,Location,Started On,Finished On\n"
    "Acme Labs,Data Engineer,Built pipelines,Santiago,Mar 2021,\n"
    "Globex,Analyst,Reports,Lima,2018-05-15,Jun 2020\n"
    "Initech,Intern,Coffee,Quito,2016,2017\n"
)
EDUCATION = (
    "School Name,Start Date,End Date,Notes,Degree Name,Activities,Field of Study,Grade\n"
    "Universidad Demo,2012,2016,,BSc,,Computing,\n"
)
SKILLS = "Name\nPython\nSQL\nPáginas Web\n"
CERTS = (
    "Name,Url,Authority,Started On,Finished On,License Number\n"
    "Cloud Basics,https://example.com/c,Demo Cloud,Jan 2022,Jan 2025,ABC1\n"
)
PROFILE = (
    "First Name,Last Name,Maiden Name,Address,Birth Date,Headline,Summary,Industry,Geo Location\n"
    "Ada,Demo,,,,Data person,About me,Software,Santiago\n"
)


def make_zip(entries: dict[str, str], bom: bool = False) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, text in entries.items():
            data = text.encode("utf-8")
            archive.writestr(name, b"\xef\xbb\xbf" + data if bom else data)
    return buffer.getvalue()


def payload(name: str, data: bytes) -> dict[str, str]:
    return {"name": name, "content_base64": base64.b64encode(data).decode()}


def test_parse_date_formats() -> None:
    assert parse_date("Mar 2021") == ParsedDate("2021-03", None)
    assert parse_date("2021-03-15") == ParsedDate("2021-03", None)
    assert parse_date("ene 2020") == ParsedDate("2020-01", None)
    assert parse_date("2021") == ParsedDate(None, "2021")
    assert parse_date("") is None
    assert parse_date("sometime") is None


def test_zip_ignores_unknown_entries_and_reads_any_folder() -> None:
    data = make_zip(
        {
            "export/Positions.csv": POSITIONS,
            "export/Messages.csv": "Secret,Body\nx,y\n",
            "Connections.csv": "First Name,Last Name\nNo,Body\n",
        }
    )
    found = collect_csvs([("export.zip", data)])
    assert list(found) == ["experiences"]


def test_bom_other_case_headers_and_preface_lines() -> None:
    text = "Notes:\nsome preface line\n\n  COMPANY NAME , title ,started on\nAcme,Dev,Mar 2021\n"
    rows = read_rows("experiences", b"\xef\xbb\xbf" + text.encode())
    assert rows == [{"company name": "Acme", "title": "Dev", "started on": "Mar 2021"}]
    parsed = parse_export([("positions.csv", b"\xef\xbb\xbf" + text.encode())])
    assert parsed["experiences"][0]["start"] == ParsedDate("2021-03", None)


def test_year_only_start_is_importable_and_unparsable_is_not(api_client: TestClient) -> None:
    positions = POSITIONS + "Umbrella,Tester,,Lima,sometime,\n"
    resp = api_client.post(
        "/api/import/linkedin/preview",
        json={"files": [payload("Positions.csv", positions.encode())]},
    )
    assert resp.status_code == 200
    new = {n["label"]: n for n in resp.json()["sections"]["experiences"]["new"]}
    intern = new["Intern en Initech"]
    assert intern["importable"] is True
    assert intern["fields"]["start_date"] == "2016"
    assert intern["fields"]["end_date"] == "2017"
    bad = new["Tester en Umbrella"]
    assert bad["importable"] is False
    assert "no se reconoce" in bad["reason"]


def test_preview_compares_every_section(api_client: TestClient, db_session: Session) -> None:
    profile_id = api_client.get("/api/profile").json()["id"]
    exp = Experience(
        profile_id=profile_id,
        company="ACME labs",
        role_title="data engineer",
        start_date="2021-03",
        is_current=True,
        short_context="Owns pipelines",
    )
    db_session.add(exp)
    db_session.add(
        Achievement(
            parent_type="experience",
            parent_id=exp.id,
            action_text="Cut cost",
            metric_value="30%",
        )
    )
    db_session.add(Skill(name="Structured Query Language", aliases_json='["sql"]'))
    db_session.add(Skill(name="Rust"))
    db_session.add(
        Education(
            profile_id=profile_id,
            institution="universidad demo",
            degree="bsc",
            field_of_study="Maths",
            start_date="2012-03",
        )
    )
    db_session.add(
        Certification(
            profile_id=profile_id,
            name="Other Cert",
            issuer="Someone",
            issue_date="2020-01",
        )
    )
    db_session.commit()

    files = [
        payload(
            "export.zip",
            make_zip(
                {
                    "Positions.csv": POSITIONS,
                    "Education.csv": EDUCATION,
                    "Skills.csv": SKILLS,
                    "Certifications.csv": CERTS,
                    "Profile.csv": PROFILE,
                },
                bom=True,
            ),
        )
    ]
    sections = api_client.post("/api/import/linkedin/preview", json={"files": files}).json()[
        "sections"
    ]

    matched = sections["experiences"]["matched"]
    assert [m["label"] for m in matched] == ["Data Engineer en Acme Labs"]
    description = next(d for d in matched[0]["differences"] if d["field"] == "description")
    assert description["linkedin"] == "Built pipelines"
    assert description["careerhub"] == "Owns pipelines\n- Cut cost [30%]"
    assert len(sections["experiences"]["new"]) == 2

    assert sections["education"]["matched"][0]["differences"][0]["field"] == "field_of_study"
    assert [m["label"] for m in sections["skills"]["matched"]] == ["SQL"]
    assert sorted(n["label"] for n in sections["skills"]["new"]) == ["Python", "Páginas Web"]
    assert sections["skills"]["missing"] == [{"label": "Rust"}]
    assert sections["certifications"]["new"][0]["label"] == "Cloud Basics (Demo Cloud)"
    assert sections["certifications"]["missing"] == [{"label": "Other Cert (Someone)"}]
    assert sections["profile"]["matched"][0]["differences"][0]["field"] == "full_name"


def test_unprovided_sections_are_not_reported_missing(api_client: TestClient) -> None:
    resp = api_client.post(
        "/api/import/linkedin/preview",
        json={"files": [payload("Skills.csv", SKILLS.encode())]},
    )
    sections = resp.json()["sections"]
    assert sections["skills"]["provided"] is True
    assert sections["experiences"]["provided"] is False


def test_unknown_files_and_bad_input_are_refused(api_client: TestClient) -> None:
    unknown = api_client.post(
        "/api/import/linkedin/preview",
        json={"files": [payload("Messages.csv", b"a,b\n1,2\n")]},
    )
    assert unknown.status_code == 400
    bad_base64 = api_client.post(
        "/api/import/linkedin/preview",
        json={"files": [{"name": "Skills.csv", "content_base64": "***"}]},
    )
    assert bad_base64.status_code == 400
    broken_zip = api_client.post(
        "/api/import/linkedin/preview",
        json={"files": [payload("export.zip", b"not a zip at all")]},
    )
    assert broken_zip.status_code == 400


def test_oversize_upload_is_refused(api_client: TestClient) -> None:
    big = b"Name\n" + b"x" * (11 * 1024 * 1024)
    resp = api_client.post(
        "/api/import/linkedin/preview", json={"files": [payload("Skills.csv", big)]}
    )
    assert resp.status_code == 413
    assert "límite" in resp.json()["detail"]


def test_apply_creates_only_selected_new_items_and_never_touches_existing(
    api_client: TestClient, db_session: Session
) -> None:
    profile_id = api_client.get("/api/profile").json()["id"]
    existing = Experience(
        profile_id=profile_id,
        company="Acme Labs",
        role_title="Data Engineer",
        start_date="2021-03",
        is_current=True,
        short_context="Original text",
    )
    db_session.add(existing)
    db_session.commit()
    existing_id = existing.id

    files = [
        payload(
            "export.zip",
            make_zip(
                {"Positions.csv": POSITIONS, "Skills.csv": SKILLS, "Education.csv": EDUCATION}
            ),
        )
    ]
    globex = "experiences:globex|analyst|2018-05"
    resp = api_client.post(
        "/api/import/linkedin/apply",
        json={
            "files": files,
            "keys": [
                globex,
                "experiences:acme labs|data engineer|2021-03",
                "experiences:initech|intern|2016",
                "education:universidad demo|bsc",
                "skills:python",
                "skills:nope",
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert sorted(body["created"]) == sorted(
        [
            globex,
            "experiences:initech|intern|2016",
            "education:universidad demo|bsc",
            "skills:python",
        ]
    )
    reasons = {s["key"]: s["reason"] for s in body["skipped"]}
    assert "Ya existe" in reasons["experiences:acme labs|data engineer|2021-03"]
    assert "No está" in reasons["skills:nope"]

    db_session.expire_all()
    experiences = db_session.exec(select(Experience)).all()
    assert len(experiences) == 3
    kept = db_session.get(Experience, existing_id)
    assert kept is not None
    assert kept.short_context == "Original text"
    created = next(e for e in experiences if e.company == "Globex")
    assert (created.start_date, created.end_date, created.is_current) == (
        "2018-05",
        "2020-06",
        False,
    )
    assert created.employment_type == "full_time"
    assert created.short_context == "Reports"
    assert [s.name for s in db_session.exec(select(Skill)).all()] == ["Python"]
    intern = next(e for e in experiences if e.company == "Initech")
    assert (intern.start_date, intern.end_date) == ("2016", "2017")
    assert [
        (e.institution, e.start_date, e.end_date) for e in db_session.exec(select(Education))
    ] == [("Universidad Demo", "2012", "2016")]


def _preview(api_client: TestClient, files: dict[str, str]) -> dict:
    zipped = make_zip(files)
    return api_client.post(
        "/api/import/linkedin/preview", json={"files": [payload("export.zip", zipped)]}
    ).json()["sections"]


def _csv(header: list[str], row: list[str]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(header)
    writer.writerow(row)
    return buffer.getvalue()


def test_dropped_line_breaks_in_the_export_are_not_differences(
    api_client: TestClient, db_session: Session
) -> None:
    api_client.get("/api/profile")
    profile = db_session.exec(select(Profile)).first()
    profile.default_headline = "Data person"
    profile.summary = "First paragraph.\n\nStack:\n\u2022 Python\n\u2022 SQL"
    db_session.add(profile)
    exp = Experience(
        profile_id=profile.id,
        company="Acme Labs",
        role_title="Data Engineer",
        start_date="2021-03",
        is_current=True,
        short_context="Owns pipelines.",
    )
    db_session.add(exp)
    db_session.add(
        Achievement(
            parent_type="experience", parent_id=exp.id, action_text="Cut cost", metric_value="30%"
        )
    )
    db_session.commit()

    profile_csv = _csv(
        ["First Name", "Last Name", "Headline", "Summary", "Geo Location"],
        ["", "", "Data person", "First paragraph.Stack:\u2022 Python\u2022 SQL", ""],
    )
    positions_csv = _csv(
        ["Company Name", "Title", "Description", "Location", "Started On", "Finished On"],
        ["Acme Labs", "Data Engineer", "Owns pipelines.- Cut cost [30%]", "", "Mar 2021", ""],
    )
    sections = _preview(api_client, {"Profile.csv": profile_csv, "Positions.csv": positions_csv})

    profile_fields = [d["field"] for d in sections["profile"]["matched"][0]["differences"]]
    assert "summary" not in profile_fields
    exp_fields = [d["field"] for d in sections["experiences"]["matched"][0]["differences"]]
    assert "description" not in exp_fields


def test_real_text_changes_are_still_differences(
    api_client: TestClient, db_session: Session
) -> None:
    api_client.get("/api/profile")
    profile = db_session.exec(select(Profile)).first()
    profile.summary = "First paragraph.\n\nStack:\n\u2022 Python"
    db_session.add(profile)
    db_session.commit()

    profile_csv = _csv(
        ["First Name", "Last Name", "Headline", "Summary", "Geo Location"],
        ["", "", "", "First paragraph.Stack:\u2022 Python\u2022 SQL", ""],
    )
    sections = _preview(api_client, {"Profile.csv": profile_csv})

    profile_fields = [d["field"] for d in sections["profile"]["matched"][0]["differences"]]
    assert "summary" in profile_fields


def test_parenthetical_suffixes_do_not_split_a_match(
    api_client: TestClient, db_session: Session
) -> None:
    profile_id = api_client.get("/api/profile").json()["id"]
    db_session.add(
        Education(
            profile_id=profile_id,
            institution="Universidad Demo (UD)",
            degree="BSc",
            field_of_study="Computing",
            start_date="2012",
        )
    )
    db_session.add(
        Certification(
            profile_id=profile_id,
            name="Cloud Basics (CB-100)",
            issuer="Demo Cloud",
            issue_date="2022-01",
        )
    )
    db_session.commit()

    sections = _preview(api_client, {"Education.csv": EDUCATION, "Certifications.csv": CERTS})

    for section in ("education", "certifications"):
        assert sections[section]["new"] == []
        assert sections[section]["missing"] == []
        assert len(sections[section]["matched"]) == 1


def test_imported_certifications_past_their_expiry_are_expired(
    api_client: TestClient, db_session: Session
) -> None:
    certs = (
        "Name,Url,Authority,Started On,Finished On,License Number\n"
        "Old Cert,,Demo Cloud,Jan 2020,Jan 2021,\n"
        "Live Cert,,Demo Cloud,Jan 2024,Jan 2099,\n"
        "Open Cert,,Demo Cloud,Jan 2024,,\n"
    )
    files = [payload("export.zip", make_zip({"Certifications.csv": certs}))]
    keys = [
        n["key"]
        for n in _preview(api_client, {"Certifications.csv": certs})["certifications"]["new"]
    ]
    resp = api_client.post("/api/import/linkedin/apply", json={"files": files, "keys": keys})
    assert len(resp.json()["created"]) == 3

    statuses = {c.name: c.status for c in db_session.exec(select(Certification)).all()}
    assert statuses == {"Old Cert": "expired", "Live Cert": "active", "Open Cert": "active"}
