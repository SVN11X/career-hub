import assert from "node:assert/strict";
import { test } from "node:test";

import {
  currentMonth,
  isValidAchievementDate,
  pickCurrentExperience,
} from "../src/content/achievement-dates.ts";

test("accepts empty, month and day dates", () => {
  for (const value of ["", "2026-12", "2026-12-21", " 2026-01 "]) {
    assert.equal(isValidAchievementDate(value), true, value);
  }
});

test("rejects other shapes", () => {
  for (const value of ["2026", "2026-13", "2026-1", "26-12", "2026-12-32", "hoy"]) {
    assert.equal(isValidAchievementDate(value), false, value);
  }
});

test("currentMonth pads the month", () => {
  assert.equal(currentMonth(new Date(2026, 0, 5)), "2026-01");
  assert.equal(currentMonth(new Date(2026, 11, 21)), "2026-12");
});

test("pickCurrentExperience takes the latest current start", () => {
  const list = [
    { id: "a", is_current: true, start_date: "2022-03" },
    { id: "b", is_current: false, start_date: "2025-01" },
    { id: "c", is_current: true, start_date: "2024-07" },
  ];
  assert.equal(pickCurrentExperience(list)?.id, "c");
  assert.equal(pickCurrentExperience([list[1]]), undefined);
  assert.equal(pickCurrentExperience([]), undefined);
});
