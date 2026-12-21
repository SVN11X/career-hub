import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MAIN_LINK_FIELDS,
  MORE_LINK_FIELDS,
  profileLinkLabel,
} from "../src/content/profile-links.ts";

const EXPECTED_LABELS: Record<string, string> = {
  linkedin: "LinkedIn",
  github: "GitHub",
  portfolio: "Portafolio",
  microsoft_learn: "Microsoft Learn",
  kaggle: "Kaggle",
  huggingface: "Hugging Face",
  orcid: "ORCID",
  google_scholar: "Google Scholar",
  other: "Otro enlace",
};

test("profileLinkLabel gives the readable name of each shared key", () => {
  for (const [key, label] of Object.entries(EXPECTED_LABELS)) {
    assert.equal(profileLinkLabel(key), label);
  }
});

test("profileLinkLabel returns an unknown key unchanged", () => {
  assert.equal(profileLinkLabel("mastodon"), "mastodon");
});

test("no key appears twice across the main and more link fields", () => {
  const keys = [...MAIN_LINK_FIELDS, ...MORE_LINK_FIELDS].map((field) => field.key);
  assert.equal(new Set(keys).size, keys.length);
});
