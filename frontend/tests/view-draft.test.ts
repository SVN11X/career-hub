import assert from "node:assert/strict";
import { test } from "node:test";

import { mergeDraft, selectionKey } from "../src/content/view-draft.ts";

const entry = (item_id: string, sort_order: number, is_visible = true, item_type = "skill") => ({
  item_type,
  item_id,
  sort_order,
  is_visible,
});

test("the key changes with visibility and order", () => {
  const saved = { a: entry("a", 10), b: entry("b", 20) };
  assert.notEqual(selectionKey(saved), selectionKey({ ...saved, b: entry("b", 20, false) }));
  assert.notEqual(selectionKey(saved), selectionKey({ ...saved, b: entry("b", 5) }));
});

test("the key ignores what saving does not store", () => {
  const saved = { a: entry("a", 10), b: entry("b", 1010, false) };
  assert.equal(selectionKey(saved), selectionKey({ a: entry("a", 40), b: entry("b", 1, false) }));
});

test("the order between types does not matter", () => {
  const first = { a: entry("a", 10), p: entry("p", 20, true, "project") };
  const second = { a: entry("a", 20), p: entry("p", 10, true, "project") };
  assert.equal(selectionKey(first), selectionKey(second));
});

test("a reload keeps unsaved choices, adds new items and drops deleted ones", () => {
  const draft = { a: entry("a", 10, false), gone: entry("gone", 20) };
  const loaded = { a: entry("a", 10), fresh: entry("fresh", 1010, false) };
  assert.deepEqual(mergeDraft(draft, loaded), {
    a: entry("a", 10, false),
    fresh: entry("fresh", 1010, false),
  });
});
