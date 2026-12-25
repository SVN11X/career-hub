import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CV_SITE,
  cvFileUrl,
  cvsAreBehind,
  cvStyle,
  cvStyles,
  splitFullProfile,
  type GeneratedCv,
} from "../src/content/generated-cvs.ts";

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

function cv(view_slug: string, cv_template: string, variants?: GeneratedCv[]): GeneratedCv {
  return {
    view_slug,
    display_name: view_slug,
    cv_template,
    page_count: 1,
    sha256: "",
    ats_passed: true,
    pdf: null,
    latex: null,
    pngs: [],
    variants,
  };
}

test("the whole profile is apart from the roles", () => {
  const { full, roles } = splitFullProfile([cv("ai", "classic"), cv("default", "classic")]);
  assert.equal(full?.view_slug, "default");
  assert.deepEqual(roles.map((r) => r.view_slug), ["ai"]);
  assert.equal(splitFullProfile([]).full, undefined);
});

test("styles keep one order, and an unknown one goes last with its own name", () => {
  const main = cv("ai", "sb2nov", [cv("ai", "new"), cv("ai", "harvard"), cv("ai", "classic")]);
  assert.deepEqual(
    cvStyles(main).map((s) => s.cv_template),
    ["classic", "harvard", "sb2nov", "new"],
  );
  assert.equal(cvStyle("new").label, "new");
});

test("a site made before the styles has one style per CV", () => {
  assert.equal(cvStyles(cv("ai", "classic")).length, 1);
});
