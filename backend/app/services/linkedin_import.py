"""Parse and compare the owner's LinkedIn data export.

The export is a zip of CSV files that LinkedIn gives the account owner. This
module only reads it and compares it with career-hub data held in plain
dictionaries. It never touches the database or the network.
"""

from __future__ import annotations

import base64
import binascii
import csv
import io
import re
import unicodedata
import zipfile
from dataclasses import dataclass
from typing import Any

from app.services.diff_engine import _format_achievement_bullet

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_MEMBER_BYTES = 5 * 1024 * 1024
HEADER_SCAN_ROWS = 20

SECTIONS = ("profile", "experiences", "education", "certifications", "skills")

CSV_NAMES = {
    "profile.csv": "profile",
    "positions.csv": "experiences",
    "education.csv": "education",
    "certifications.csv": "certifications",
    "skills.csv": "skills",
}

REQUIRED_HEADERS = {
    "profile": ("first name",),
    "experiences": ("company name", "title"),
    "education": ("school name",),
    "certifications": ("name",),
    "skills": ("name",),
}

MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
    "ene": 1, "abr": 4, "ago": 8, "dic": 12, "sept": 9, "set": 9,
}  # fmt: skip


class ImportInputError(ValueError):
    """The upload cannot be read. The message is shown to the owner in Spanish."""


@dataclass(frozen=True)
class ParsedDate:
    month: str | None  # YYYY-MM
    year: str | None  # YYYY when the month is unknown


def normalize(text: str | None) -> str:
    """Lowercase, strip accents and collapse spaces so names compare loosely."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", stripped).strip().casefold()


def parse_date(raw: str | None) -> ParsedDate | None:
    """Read 'Mar 2021', '2021-03-15', '03/2021' or '2021'. A bare year stays a year."""
    value = (raw or "").strip()
    if not value:
        return None
    iso = re.fullmatch(r"(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[ T].*)?", value)
    if iso and 1 <= int(iso.group(2)) <= 12:
        return ParsedDate(f"{iso.group(1)}-{int(iso.group(2)):02d}", None)
    slash = re.fullmatch(r"(\d{1,2})/(\d{4})", value)
    if slash and 1 <= int(slash.group(1)) <= 12:
        return ParsedDate(f"{slash.group(2)}-{int(slash.group(1)):02d}", None)
    named = re.fullmatch(r"(?:\d{1,2}\s+)?([A-Za-z]+)\.?,?\s+(?:\d{1,2},?\s+)?(\d{4})", value)
    if named:
        month = MONTHS.get(normalize(named.group(1))[:4]) or MONTHS.get(
            normalize(named.group(1))[:3]
        )
        if month:
            return ParsedDate(f"{named.group(2)}-{month:02d}", None)
    if re.fullmatch(r"\d{4}", value):
        return ParsedDate(None, value)
    return None


def decode_files(files: list[tuple[str, str]]) -> list[tuple[str, bytes]]:
    """Decode base64 uploads and refuse anything above the size limit."""
    decoded: list[tuple[str, bytes]] = []
    total = 0
    for name, content in files:
        if len(content) > MAX_UPLOAD_BYTES * 4 // 3 + 8:
            raise ImportInputError(
                f"El archivo '{name}' supera el límite de {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
            )
        try:
            data = base64.b64decode(content, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ImportInputError(f"No se pudo leer el archivo '{name}'.") from exc
        total += len(data)
        if total > MAX_UPLOAD_BYTES:
            raise ImportInputError(
                f"Los archivos superan el límite de {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
            )
        decoded.append((name, data))
    return decoded


def _basename(name: str) -> str:
    return name.replace("\\", "/").rsplit("/", 1)[-1].strip().casefold()


def collect_csvs(files: list[tuple[str, bytes]]) -> dict[str, bytes]:
    """Return the bytes of the five known CSV files, keyed by section."""
    found: dict[str, bytes] = {}
    for name, data in files:
        if _basename(name).endswith(".zip") or zipfile.is_zipfile(io.BytesIO(data)):
            try:
                archive = zipfile.ZipFile(io.BytesIO(data))
            except zipfile.BadZipFile as exc:
                raise ImportInputError(f"El archivo '{name}' no es un zip válido.") from exc
            with archive:
                for info in archive.infolist():
                    section = CSV_NAMES.get(_basename(info.filename))
                    if section is None or info.is_dir() or section in found:
                        continue
                    if info.file_size > MAX_MEMBER_BYTES:
                        raise ImportInputError(
                            f"'{info.filename}' dentro del zip supera el límite de "
                            f"{MAX_MEMBER_BYTES // (1024 * 1024)} MB."
                        )
                    found[section] = archive.read(info)
        else:
            section = CSV_NAMES.get(_basename(name))
            if section is not None:
                found[section] = data
    return found


def read_rows(section: str, data: bytes) -> list[dict[str, str]]:
    """Read a CSV, locating the header row and ignoring header case and spacing."""
    text = data.decode("utf-8-sig", errors="replace")
    rows = list(csv.reader(io.StringIO(text)))
    required = REQUIRED_HEADERS[section]
    for index, row in enumerate(rows[:HEADER_SCAN_ROWS]):
        headers = [re.sub(r"\s+", " ", cell).strip().casefold() for cell in row]
        if all(req in headers for req in required):
            result = []
            for values in rows[index + 1 :]:
                if not any(cell.strip() for cell in values):
                    continue
                result.append(
                    {
                        header: values[i].strip() if i < len(values) else ""
                        for i, header in enumerate(headers)
                        if header
                    }
                )
            return result
    return []


def _get(row: dict[str, str], *names: str) -> str:
    for name in names:
        if row.get(name):
            return row[name]
    return ""


def _date_problem(label: str, parsed: ParsedDate | None, raw: str) -> str | None:
    if raw.strip() and parsed is None:
        return f"{label}: no se reconoce la fecha '{raw}'."
    return None


def _parse_experience(row: dict[str, str]) -> dict[str, Any] | None:
    company = _get(row, "company name", "company")
    title = _get(row, "title")
    if not company or not title:
        return None
    start_raw = _get(row, "started on", "start date")
    end_raw = _get(row, "finished on", "end date")
    start, end = parse_date(start_raw), parse_date(end_raw)
    problems = [
        p
        for p in (
            _date_problem("Inicio", start, start_raw)
            if start_raw.strip()
            else "Falta la fecha de inicio.",
            _date_problem("Fin", end, end_raw),
        )
        if p
    ]
    start_key = (start.month or start.year or "") if start else ""
    return {
        "key": f"experiences:{normalize(company)}|{normalize(title)}|{start_key}",
        "label": f"{title} en {company}",
        "company": company,
        "title": title,
        "start": start,
        "end": end,
        "location": _get(row, "location"),
        "description": _get(row, "description"),
        "problems": problems,
    }


def _parse_education(row: dict[str, str]) -> dict[str, Any] | None:
    school = _get(row, "school name", "school")
    degree = _get(row, "degree name", "degree")
    if not school:
        return None
    start_raw = _get(row, "start date", "started on")
    end_raw = _get(row, "end date", "finished on")
    start, end = parse_date(start_raw), parse_date(end_raw)
    problems = [
        p
        for p in (
            _date_problem("Inicio", start, start_raw)
            if start_raw.strip()
            else "Falta la fecha de inicio.",
            _date_problem("Fin", end, end_raw),
        )
        if p
    ]
    return {
        "key": f"education:{normalize(school)}|{normalize(degree)}",
        "label": f"{degree} en {school}" if degree else school,
        "institution": school,
        "degree": degree,
        "field_of_study": _get(row, "field of study"),
        "start": start,
        "end": end,
        "honors": _get(row, "grade"),
        "problems": problems,
    }


def _parse_certification(row: dict[str, str]) -> dict[str, Any] | None:
    name = _get(row, "name")
    if not name:
        return None
    issuer = _get(row, "authority")
    start_raw = _get(row, "started on")
    end_raw = _get(row, "finished on")
    start, end = parse_date(start_raw), parse_date(end_raw)
    problems = [
        p
        for p in (
            _date_problem("Emisión", start, start_raw)
            if start_raw.strip()
            else "Falta la fecha de emisión.",
            _date_problem("Vencimiento", end, end_raw),
        )
        if p
    ]
    return {
        "key": f"certifications:{normalize(name)}|{normalize(issuer)}",
        "label": f"{name} ({issuer})" if issuer else name,
        "name": name,
        "issuer": issuer,
        "start": start,
        "end": end,
        "credential_url": _get(row, "url"),
        "credential_id": _get(row, "license number"),
        "problems": problems,
    }


def _parse_skill(row: dict[str, str]) -> dict[str, Any] | None:
    name = _get(row, "name")
    if not name:
        return None
    return {"key": f"skills:{normalize(name)}", "label": name, "name": name, "problems": []}


_PARSERS = {
    "experiences": _parse_experience,
    "education": _parse_education,
    "certifications": _parse_certification,
    "skills": _parse_skill,
}


def parse_export(files: list[tuple[str, bytes]]) -> dict[str, Any]:
    """Parse the known CSVs. Sections without a file are absent from the result."""
    parsed: dict[str, Any] = {}
    for section, data in collect_csvs(files).items():
        rows = read_rows(section, data)
        if section == "profile":
            if rows:
                row = rows[0]
                parsed["profile"] = {
                    "full_name": " ".join(
                        p for p in (_get(row, "first name"), _get(row, "last name")) if p
                    ),
                    "default_headline": _get(row, "headline"),
                    "summary": _get(row, "summary"),
                    "location": _get(row, "geo location", "location"),
                }
            continue
        items: dict[str, dict[str, Any]] = {}
        for row in rows:
            item = _PARSERS[section](row)
            if item is not None:
                items.setdefault(item["key"], item)
        parsed[section] = list(items.values())
    return parsed


def date_value(parsed: ParsedDate | None) -> str | None:
    """The stored date: YYYY-MM, or YYYY when LinkedIn gives no month."""
    if parsed is None:
        return None
    return parsed.month or parsed.year


def _date_label(parsed: ParsedDate | None) -> str:
    return date_value(parsed) or ""


def _same_start(linkedin: ParsedDate | None, stored: str) -> bool:
    if linkedin is None:
        return False
    if linkedin.month:
        return stored[:7] == linkedin.month
    return bool(linkedin.year) and stored[:4] == linkedin.year


def _text_key(text: str | None) -> str:
    """Compare text as LinkedIn exports it. The export drops line breaks, so spacing and bullet
    marks never count as a difference."""
    return re.sub(r"[\s•·▪◦*\-–—]+", "", normalize(text))


def _name_key(text: str | None) -> str:
    """Match names the way the owner writes them in career-hub, where an acronym or exam code in
    parentheses, such as "(MIT)" or "(DP-700)", is often added to the name LinkedIn has."""
    return normalize(re.sub(r"\([^)]*\)", " ", text or "")) or normalize(text)


def career_hub_description(exp: dict[str, Any]) -> str:
    """The description career-hub generates for LinkedIn: context plus bullets."""
    lines: list[str] = []
    if exp.get("short_context"):
        lines.append(exp["short_context"].strip())
    lines.extend(_format_achievement_bullet(a) for a in exp.get("achievements", []))
    return "\n".join(lines)


def _diff(
    field: str, linkedin: str, careerhub: str, *, loose: bool = True
) -> dict[str, str] | None:
    same = _text_key(linkedin) == _text_key(careerhub) if loose else linkedin == careerhub
    if same:
        return None
    return {"field": field, "linkedin": linkedin, "careerhub": careerhub}


def _public_new(item: dict[str, Any], fields: dict[str, str]) -> dict[str, Any]:
    return {
        "key": item["key"],
        "label": item["label"],
        "fields": fields,
        "importable": not item["problems"],
        "reason": " ".join(item["problems"]) or None,
    }


def _compare_profile(parsed: dict[str, str], current: dict[str, str]) -> dict[str, Any]:
    diffs = [
        d
        for d in (
            _diff(field, parsed[field], current.get(field, ""))
            for field in ("full_name", "default_headline", "summary", "location")
            if parsed[field]
        )
        if d
    ]
    return {
        "provided": True,
        "new": [],
        "matched": [{"label": "Perfil", "differences": diffs}],
        "missing": [],
    }


def _compare_experiences(
    items: list[dict[str, Any]], current: list[dict[str, Any]]
) -> dict[str, Any]:
    new, matched, used = [], [], set()
    for item in items:
        hit = next(
            (
                c
                for c in current
                if normalize(c["company"]) == normalize(item["company"])
                and normalize(c["role_title"]) == normalize(item["title"])
                and _same_start(item["start"], c["start_date"])
            ),
            None,
        )
        if hit is None:
            new.append(
                _public_new(
                    item,
                    {
                        "company": item["company"],
                        "role_title": item["title"],
                        "start_date": _date_label(item["start"]),
                        "end_date": _date_label(item["end"]) or "Presente",
                        "location": item["location"],
                        "short_context": item["description"],
                    },
                )
            )
            continue
        used.add(hit["id"])
        diffs = [
            d
            for d in (
                _diff("location", item["location"], hit["location"]) if item["location"] else None,
                _diff(
                    "end_date",
                    _date_label(item["end"]) or "Presente",
                    "Presente" if hit["is_current"] or not hit["end_date"] else hit["end_date"],
                )
                if item["end"] is None or item["end"].month
                else None,
            )
            if d
        ]
        local = career_hub_description(hit)
        if _text_key(item["description"]) != _text_key(local):
            diffs.append(
                {"field": "description", "linkedin": item["description"], "careerhub": local}
            )
        matched.append({"label": item["label"], "differences": diffs})
    missing = [
        {"label": f"{c['role_title']} en {c['company']}"} for c in current if c["id"] not in used
    ]
    return {"provided": True, "new": new, "matched": matched, "missing": missing}


def _compare_education(
    items: list[dict[str, Any]], current: list[dict[str, Any]]
) -> dict[str, Any]:
    new, matched, used = [], [], set()
    for item in items:
        hit = next(
            (
                c
                for c in current
                if _name_key(c["institution"]) == _name_key(item["institution"])
                and _name_key(c["degree"]) == _name_key(item["degree"])
            ),
            None,
        )
        if hit is None:
            new.append(
                _public_new(
                    item,
                    {
                        "institution": item["institution"],
                        "degree": item["degree"],
                        "field_of_study": item["field_of_study"],
                        "start_date": _date_label(item["start"]),
                        "end_date": _date_label(item["end"]),
                    },
                )
            )
            continue
        used.add(hit["id"])
        diffs = [
            d
            for d in (
                _diff("field_of_study", item["field_of_study"], hit["field_of_study"])
                if item["field_of_study"]
                else None,
            )
            if d
        ]
        matched.append({"label": item["label"], "differences": diffs})
    missing = [
        {"label": f"{c['degree']} en {c['institution']}"} for c in current if c["id"] not in used
    ]
    return {"provided": True, "new": new, "matched": matched, "missing": missing}


def _compare_certifications(
    items: list[dict[str, Any]], current: list[dict[str, Any]]
) -> dict[str, Any]:
    new, matched, used = [], [], set()
    for item in items:
        hit = next(
            (
                c
                for c in current
                if _name_key(c["name"]) == _name_key(item["name"])
                and _name_key(c["issuer"]) == _name_key(item["issuer"])
            ),
            None,
        )
        if hit is None:
            new.append(
                _public_new(
                    item,
                    {
                        "name": item["name"],
                        "issuer": item["issuer"],
                        "issue_date": _date_label(item["start"]),
                        "expiry_date": _date_label(item["end"]),
                        "credential_url": item["credential_url"],
                        "credential_id": item["credential_id"],
                    },
                )
            )
            continue
        used.add(hit["id"])
        diffs = [
            d
            for d in (
                _diff(
                    "credential_url",
                    item["credential_url"],
                    hit["credential_url"] or "",
                    loose=False,
                )
                if item["credential_url"]
                else None,
                _diff(
                    "credential_id", item["credential_id"], hit["credential_id"] or "", loose=False
                )
                if item["credential_id"]
                else None,
            )
            if d
        ]
        matched.append({"label": item["label"], "differences": diffs})
    missing = [{"label": f"{c['name']} ({c['issuer']})"} for c in current if c["id"] not in used]
    return {"provided": True, "new": new, "matched": matched, "missing": missing}


def _compare_skills(items: list[dict[str, Any]], current: list[dict[str, Any]]) -> dict[str, Any]:
    names = {normalize(n): c["id"] for c in current for n in [c["name"], *c.get("aliases", [])]}
    new, matched = [], []
    used: set[str] = set()
    for item in items:
        skill_id = names.get(normalize(item["name"]))
        if skill_id is None:
            new.append(_public_new(item, {"name": item["name"]}))
        else:
            used.add(skill_id)
            matched.append({"label": item["label"], "differences": []})
    missing = [{"label": c["name"]} for c in current if c["id"] not in used]
    return {"provided": True, "new": new, "matched": matched, "missing": missing}


def compare_export(parsed: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """Compare a parsed export with career-hub data. Sections without a file say so."""
    result: dict[str, Any] = {
        s: {"provided": False, "new": [], "matched": [], "missing": []} for s in SECTIONS
    }
    if "profile" in parsed:
        result["profile"] = _compare_profile(parsed["profile"], current["profile"])
    if "experiences" in parsed:
        result["experiences"] = _compare_experiences(parsed["experiences"], current["experiences"])
    if "education" in parsed:
        result["education"] = _compare_education(parsed["education"], current["education"])
    if "certifications" in parsed:
        result["certifications"] = _compare_certifications(
            parsed["certifications"], current["certifications"]
        )
    if "skills" in parsed:
        result["skills"] = _compare_skills(parsed["skills"], current["skills"])
    return result
