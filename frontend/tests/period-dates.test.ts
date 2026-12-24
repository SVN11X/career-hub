import assert from "node:assert/strict";
import { test } from "node:test";

import { isValidPeriodDate } from "../src/content/period-dates.ts";

test("accepts empty, year, month and day dates", () => {
  for (const value of ["", "2016", "2024-07", "2024-07-31", " 2024-07 "]) {
    assert.equal(isValidPeriodDate(value), true, value);
  }
});

test("rejects other shapes", () => {
  for (const value of ["julio 2024", "2024-13", "2024-7", "07-2024", "2024-", "24"]) {
    assert.equal(isValidPeriodDate(value), false, value);
  }
});
