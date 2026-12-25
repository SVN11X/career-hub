import assert from "node:assert/strict";
import { test } from "node:test";

import { parseRoute, PROFILE_SECTIONS, routeHash } from "../src/content/routes.ts";

test("every address leads back to its screen and section", () => {
  for (const { id } of PROFILE_SECTIONS) {
    const route = { screen: "editor", section: id } as const;
    assert.deepEqual(parseRoute(routeHash(route)), route);
  }
  for (const screen of ["views", "preview", "cvs", "sync", "import", "openings"] as const) {
    const route = { screen, section: "bio" } as const;
    assert.deepEqual(parseRoute(routeHash(route)), route);
  }
});

test("a profile address without a known section opens the first one", () => {
  assert.deepEqual(parseRoute("#perfil"), { screen: "editor", section: "bio" });
  assert.deepEqual(parseRoute("#perfil/otra"), { screen: "editor", section: "bio" });
});

test("an empty or unknown address names no screen", () => {
  for (const hash of ["", "#", "#otra", "#toString"]) assert.equal(parseRoute(hash), null, hash);
});
