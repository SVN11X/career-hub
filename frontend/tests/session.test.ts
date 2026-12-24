import assert from "node:assert/strict";
import { test } from "node:test";

import { loginProblem, needsLogin } from "../src/content/session.ts";

test("only the hosted app without an account asks for login", () => {
  assert.equal(needsLogin({ hosted: false, email: null }), false);
  assert.equal(needsLogin({ hosted: true, email: "a@b.cl" }), false);
  assert.equal(needsLogin({ hosted: true, email: null }), true);
});

test("a refused login is explained", () => {
  assert.equal(loginProblem(""), null);
  assert.equal(loginProblem("?login=otro"), null);
  assert.match(loginProblem("?login=rechazado") ?? "", /cuenta de Google autorizada/);
});
