import assert from "node:assert/strict";
import { test } from "node:test";

import { viewItems } from "../src/content/view-items.ts";

type Contract = Parameters<typeof viewItems>[0];
type View = Parameters<typeof viewItems>[1];

const contract = {
  experiences: [{ id: "e1", achievements: [{ id: "a1" }, { id: "a2" }] }, { id: "e2", achievements: [] }],
  projects: [
    { id: "p1", status: "active", achievements: [] },
    { id: "p2", status: "archived", achievements: [] },
  ],
  education: [{ id: "ed1" }],
  certifications: [
    { id: "c1", status: "active" },
    { id: "c2", status: "expired" },
  ],
  skills_catalog: [{ id: "s1" }, { id: "s2" }],
} as unknown as Contract;

function view(types: Partial<View["include_ids_by_type"]>): View {
  const all = {
    experiences: [],
    achievements: [],
    projects: [],
    education: [],
    certifications: [],
    skills: [],
    ...types,
  };
  return { include_ids: Object.values(all).flat(), include_ids_by_type: all } as unknown as View;
}

const ids = (items: { id: string }[]) => items.map((item) => item.id);

test("a view without a selection has every active item", () => {
  const items = viewItems(contract, view({}));
  assert.deepEqual(ids(items.experiences), ["e1", "e2"]);
  assert.deepEqual(ids(items.experiences[0]!.achievements), ["a1", "a2"]);
  assert.deepEqual(ids(items.projects), ["p1"]);
  assert.deepEqual(ids(items.education), ["ed1"]);
  assert.deepEqual(ids(items.certifications), ["c1"]);
  assert.deepEqual(ids(items.skills_catalog), ["s1", "s2"]);
});

test("a view with a selection has only its items, in its order", () => {
  const items = viewItems(
    contract,
    view({ experiences: ["e1"], achievements: ["a2"], skills: ["s2", "s1"] }),
  );
  assert.deepEqual(ids(items.experiences), ["e1"]);
  assert.deepEqual(ids(items.experiences[0]!.achievements), ["a2"]);
  assert.deepEqual(ids(items.projects), []);
  assert.deepEqual(ids(items.skills_catalog), ["s2", "s1"]);
});
