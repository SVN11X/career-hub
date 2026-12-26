import assert from "node:assert/strict";
import { test } from "node:test";

import {
  activeFilters,
  applications,
  DEFAULT_FILTERS,
  filterOpenings,
  pickForToday,
  salaryText,
  statusSaved,
  technologyDemand,
  type Opening,
} from "../src/content/openings.ts";

function opening(id: string, changes: Partial<Opening> = {}): Opening {
  return {
    id,
    company: "Lisit",
    title: "Data Engineer",
    url: "https://example.com",
    score: 80,
    status: "new",
    status_changed_at: null,
    is_active: true,
    first_seen_at: "2026-12-22T00:00:00Z",
    last_seen_at: "2026-12-23T00:00:00Z",
    published_at: null,
    age_days: 3,
    band: "priority",
    renewed: false,
    possibly_closed: false,
    description: "",
    location: "Santiago",
    modality: "hybrid",
    seniority: "senior",
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    matched_skills: [],
    missing_keywords: [],
    components: {},
    recommended_view: null,
    disqualified_reason: null,
    ...changes,
  };
}

const ids = (list: Opening[]) => list.map((o) => o.id);

test("today puts the newest group first, then the score", () => {
  const list = [
    opening("late", { band: "selective", score: 90 }),
    opening("normal", { band: "normal", score: 85 }),
    opening("low", { score: 60 }),
    opening("high", { score: 70 }),
  ];
  assert.deepEqual(ids(pickForToday(list)), ["high", "low", "normal", "late"]);
});

test("today leaves out what is not worth it", () => {
  const list = [
    opening("weak", { score: 54 }),
    opening("late", { band: "selective", score: 74 }),
    opening("old", { band: "old", score: 99 }),
    opening("closed", { possibly_closed: true }),
    opening("reviewed", { status: "reviewed" }),
    opening("renewed", { band: "old", renewed: true, score: 75 }),
  ];
  assert.deepEqual(ids(pickForToday(list)), ["renewed"]);
});

test("today shows five at most", () => {
  assert.equal(pickForToday(Array.from({ length: 8 }, (_, i) => opening(String(i)))).length, 5);
});

test("the search ignores accents and needs every word", () => {
  const list = [
    opening("a", { title: "Ingeniería de Datos", missing_keywords: ["AWS"] }),
    opening("b", { title: "Ingeniería civil" }),
  ];
  assert.deepEqual(ids(filterOpenings(list, { ...DEFAULT_FILTERS, text: "ingenieria aws" })), ["a"]);
});

test("the default list hides decided and closed openings", () => {
  const list = [
    opening("new"),
    opening("reviewed", { status: "reviewed" }),
    opening("applied", { status: "applied" }),
    opening("discarded", { status: "discarded" }),
    opening("closed", { possibly_closed: true }),
  ];
  assert.deepEqual(ids(filterOpenings(list, DEFAULT_FILTERS)), ["new", "reviewed"]);
  assert.equal(filterOpenings(list, { ...DEFAULT_FILTERS, status: "all" }).length, 5);
  assert.deepEqual(ids(filterOpenings(list, { ...DEFAULT_FILTERS, status: "applied" })), ["applied"]);
});

test("each filter narrows the list", () => {
  const list = [
    opening("a", { salary_min: 1000, modality: "remote", seniority: "junior", age_days: 2 }),
    opening("b", { score: 40, age_days: 20 }),
  ];
  for (const change of [
    { minScore: 55 },
    { maxAge: 7 },
    { modality: "remote" },
    { seniority: "junior" },
    { withSalary: true },
  ]) {
    assert.deepEqual(ids(filterOpenings(list, { ...DEFAULT_FILTERS, ...change })), ["a"]);
  }
});

test("demand counts only open openings that fit", () => {
  const demand = technologyDemand([
    opening("a", { matched_skills: ["SQL", "Python"], missing_keywords: ["AWS"] }),
    opening("b", { matched_skills: ["SQL"], missing_keywords: ["AWS", "dbt"] }),
    opening("c", { score: 30, missing_keywords: ["Java"] }),
    opening("d", { possibly_closed: true, missing_keywords: ["Java"] }),
  ]);
  assert.equal(demand.total, 2);
  assert.deepEqual(demand.have, [["SQL", 2], ["Python", 1]]);
  assert.deepEqual(demand.missing, [["AWS", 2], ["dbt", 1]]);
});

test("an application asks for follow up after ten days", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const list = applications(
    [
      opening("recent", { status: "applied", status_changed_at: "2026-12-15T11:00:00Z" }),
      opening("waiting", { status: "applied", status_changed_at: "2026-12-14T11:00:00Z" }),
      opening("new"),
    ],
    now,
  );
  assert.deepEqual(
    list.map((a) => [a.opening.id, a.days, a.followUp]),
    [["waiting", 10, true], ["recent", 9, false]],
  );
});

test("salary shows one amount or a range", () => {
  assert.equal(salaryText(opening("a")), null);
  assert.equal(salaryText(opening("a", { salary_min: 900, salary_max: 900, salary_currency: "USD" })), "USD 900");
  assert.match(salaryText(opening("a", { salary_min: 900, salary_max: 950, salary_currency: "USD" })) ?? "", /^USD 900 a 950$/);
});

test("only the filters that differ from the default are active, in the order of the form", () => {
  assert.deepEqual(activeFilters(DEFAULT_FILTERS), []);
  assert.deepEqual(activeFilters({ ...DEFAULT_FILTERS, text: "  " }), []);
  assert.deepEqual(
    activeFilters({
      text: " spark ",
      status: "all",
      minScore: 55,
      maxAge: 7,
      modality: "remote",
      seniority: "senior",
      withSalary: true,
    }).map((f) => f.label),
    ['"spark"', "Todas, también las cerradas", "55 puntos o más", "Hasta 7 días", "Remoto", "Senior", "Con sueldo publicado"],
  );
  assert.deepEqual(activeFilters({ ...DEFAULT_FILTERS, status: "applied" }), [{ key: "status", label: "Postulé" }]);
});

test("the confirmation names the opening and its new status", () => {
  assert.equal(statusSaved(opening("a"), "applied"), "Data Engineer, de Lisit, quedó como: Postulé.");
});
