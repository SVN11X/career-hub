import assert from "node:assert/strict";
import { test } from "node:test";

import { certificationCostLabel, hideFreeCertifications } from "../src/content/certification-cost.ts";

test("labels paid and free, nothing for empty", () => {
  assert.equal(certificationCostLabel("paid"), "Pagada");
  assert.equal(certificationCostLabel("free"), "Gratuita");
  assert.equal(certificationCostLabel(null), null);
  assert.equal(certificationCostLabel(undefined), null);
});

test("hides only free certifications", () => {
  const items = [{ id: "a", cost: "paid" as const }, { id: "b", cost: "free" as const }, { id: "c" }];
  assert.deepEqual(
    hideFreeCertifications(items).map((i) => i.id),
    ["a", "c"],
  );
});
