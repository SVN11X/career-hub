import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanLanguages, languageText } from "../src/content/languages.ts";

test("a language reads as in the CV", () => {
  assert.equal(languageText({ name: "Español", level: "native" }), "Español: Nativo");
  assert.equal(languageText({ name: "Inglés", level: "B1" }), "Inglés: B1");
});

test("a row without a name is not saved", () => {
  assert.deepEqual(
    cleanLanguages([
      { name: " Inglés ", level: "B1" },
      { name: " ", level: "A1" },
    ]),
    [{ name: "Inglés", level: "B1" }],
  );
});
