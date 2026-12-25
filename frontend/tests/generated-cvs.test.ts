import assert from "node:assert/strict";
import { test } from "node:test";

import { CV_SITE, cvFileUrl, cvsAreBehind } from "../src/content/generated-cvs.ts";

const MADE = "2026-12-24T01:08:19.251439+00:00";

test("a file address changes when the CV changes", () => {
  const url = cvFileUrl("default/CV.pdf", { sha256: "6b4a639fb60ebfaa" });
  assert.equal(url, `${CV_SITE}default/CV.pdf?v=6b4a639fb60e`);
  assert.notEqual(url, cvFileUrl("default/CV.pdf", { sha256: "7acdb800d41de677" }));
});

test("CVs are behind only after a later publication to GitHub", () => {
  const at = (mode: string, published_at: string) => [{ mode, published_at }];
  assert.equal(cvsAreBehind(MADE, []), false);
  assert.equal(cvsAreBehind(MADE, at("github", "2026-12-24T01:07:00Z")), false);
  assert.equal(cvsAreBehind(MADE, at("github", "2026-12-24T01:09:00Z")), true);
  assert.equal(cvsAreBehind(MADE, at("dry_run", "2026-12-24T01:09:00Z")), false);
});

test("a time without a zone is read as UTC", () => {
  const at = (published_at: string) => [{ mode: "github", published_at }];
  assert.equal(cvsAreBehind(MADE, at("2026-12-24T01:07:00.123456")), false);
  assert.equal(cvsAreBehind(MADE, at("2026-12-24T01:09:00.123456")), true);
});
