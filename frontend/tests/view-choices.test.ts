import assert from "node:assert/strict";
import { test } from "node:test";

import {
  type CuratableItem,
  includedItems,
  isIncluded,
  isWholeDraft,
  moveItem,
  selectionKey,
  setIncluded,
} from "../src/content/view-draft.ts";

const item = (
  itemType: CuratableItem["itemType"],
  itemId: string,
  rest: Partial<CuratableItem> = {},
): CuratableItem => ({
  itemType,
  itemId,
  title: itemId,
  subtitle: "",
  skillNames: [],
  active: true,
  children: [],
  ...rest,
});

const a1 = item("achievement", "a1");
const a2 = item("achievement", "a2");
const a3 = item("achievement", "a3");
const job = item("experience", "job", { children: [a1, a2] });
const oldJob = item("experience", "old", { children: [a3] });
const project = item("project", "p1");
const archived = item("project", "p2", { active: false });
const items = [job, oldJob, project, archived];

const draftWith = (...marked: string[]) =>
  Object.fromEntries(
    items
      .flatMap((parent) => [parent, ...parent.children])
      .map((i, index) => [
        `${i.itemType}:${i.itemId}`,
        {
          item_type: i.itemType,
          item_id: i.itemId,
          sort_order: (index + 1) * 10,
          is_visible: marked.includes(i.itemId),
        },
      ]),
  );

const marked = (draft: ReturnType<typeof draftWith>) =>
  Object.values(draft)
    .filter((entry) => entry.is_visible)
    .map((entry) => entry.item_id);

test("without marks the view shows the whole active profile as included", () => {
  const draft = draftWith();
  assert.equal(isWholeDraft(draft), true);
  assert.equal(isIncluded(draft, job), true);
  assert.equal(isIncluded(draft, archived), false);
});

test("removing one item from the whole profile keeps the rest", () => {
  const next = setIncluded(draftWith(), items, [project], false);
  assert.deepEqual(marked(next), ["job", "a1", "a2", "old", "a3"]);
  assert.equal(isIncluded(next, project), false);
});

test("removing a job also removes its achievements, so the CV does not bring it back", () => {
  const next = setIncluded(draftWith("job", "a1", "a2", "p1"), items, [job], false);
  assert.deepEqual(marked(next), ["p1"]);
});

test("adding a job adds its achievements, and adding an achievement adds its job", () => {
  assert.deepEqual(marked(setIncluded(draftWith("p1"), items, [job], true)), [
    "job",
    "a1",
    "a2",
    "p1",
  ]);
  assert.deepEqual(marked(setIncluded(draftWith("p1"), items, [a3], true)), ["old", "a3", "p1"]);
});

test("removing a whole list at once does not fall back to the whole profile halfway", () => {
  const next = setIncluded(draftWith("p1"), items, [project, archived], false);
  assert.deepEqual(marked(next), []);
});

test("included items follow the order of the draft", () => {
  const draft = draftWith("job", "a1", "a2");
  draft["achievement:a2"]!.sort_order = 1;
  assert.deepEqual(
    includedItems(draft, job.children).map((i) => i.itemId),
    ["a2", "a1"],
  );
});

test("moving an item swaps it with its included neighbour and nothing else", () => {
  const draft = draftWith("job", "a1", "a2", "old", "a3");
  const next = moveItem(draft, job.children, a2, -1);
  assert.deepEqual(
    includedItems(next, job.children).map((i) => i.itemId),
    ["a2", "a1"],
  );
  assert.equal(
    selectionKey(next),
    "achievement:a2|achievement:a1|achievement:a3|experience:job|experience:old",
  );
  assert.equal(moveItem(draft, job.children, a1, -1), draft);
});
