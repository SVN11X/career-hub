import assert from "node:assert/strict";
import { test } from "node:test";

import { isCertification } from "../src/content/credential-kind.ts";

test("exam credentials are certifications", () => {
  assert.equal(isCertification("Microsoft Certified: Fabric Data Engineer Associate (DP-700)"), true);
  assert.equal(isCertification("AWS Certified Solutions Architect – Associate"), true);
});

test("accreditations and Applied Skills are not certifications", () => {
  assert.equal(isCertification("Academy Accreditation - Generative AI Fundamentals"), false);
  assert.equal(
    isCertification("Databricks Academy Accreditation: Generative AI Fundamentals"),
    false,
  );
  assert.equal(
    isCertification("Microsoft Applied Skills: Create and manage canvas apps with Power Apps"),
    false,
  );
});
