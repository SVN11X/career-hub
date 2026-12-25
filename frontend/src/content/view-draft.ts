import type { ViewItemType } from "../api/types";

/** Something the owner can put in a view. The children of a job or project are its achievements. */
export interface CuratableItem {
  itemType: ViewItemType;
  itemId: string;
  title: string;
  subtitle: string;
  skillNames: string[];
  /** Part of the whole profile, so neither archived nor expired. */
  active: boolean;
  children: CuratableItem[];
}

interface SelectionEntry {
  item_type: string;
  item_id: string;
  sort_order: number;
  is_visible: boolean;
}

/** What saving the draft would store: the visible items of each type, in order. */
export function selectionKey(draft: Record<string, SelectionEntry>): string {
  return Object.values(draft)
    .filter((entry) => entry.is_visible)
    .sort((a, b) => a.item_type.localeCompare(b.item_type) || a.sort_order - b.sort_order)
    .map((entry) => `${entry.item_type}:${entry.item_id}`)
    .join("|");
}

/** Bring reloaded items into a draft without losing its unsaved choices. */
export function mergeDraft<T extends SelectionEntry>(
  draft: Record<string, T>,
  loaded: Record<string, T>,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(loaded).map(([key, entry]) => [key, draft[key] ?? entry]),
  );
}

export function itemKey(item: Pick<CuratableItem, "itemType" | "itemId">): string {
  return `${item.itemType}:${item.itemId}`;
}

/** A draft without marks means the whole active profile, as in cv-generator. */
export function isWholeDraft(draft: Record<string, SelectionEntry>): boolean {
  return !Object.values(draft).some((entry) => entry.is_visible);
}

export function isIncluded(draft: Record<string, SelectionEntry>, item: CuratableItem): boolean {
  return isWholeDraft(draft) ? item.active : (draft[itemKey(item)]?.is_visible ?? false);
}

export function sortByDraft(
  draft: Record<string, SelectionEntry>,
  items: CuratableItem[],
): CuratableItem[] {
  const order = (item: CuratableItem) => draft[itemKey(item)]?.sort_order ?? 0;
  return [...items].sort((a, b) => order(a) - order(b));
}

/** The included items of a list, in the order of the draft. */
export function includedItems(
  draft: Record<string, SelectionEntry>,
  items: CuratableItem[],
): CuratableItem[] {
  return sortByDraft(draft, items).filter((item) => isIncluded(draft, item));
}

/**
 * Add or remove items. A job goes with its achievements, because the CV shows a job when any of
 * its achievements is marked. Changing the whole profile marks the rest of it.
 */
export function setIncluded<T extends SelectionEntry>(
  draft: Record<string, T>,
  items: CuratableItem[],
  targets: CuratableItem[],
  included: boolean,
): Record<string, T> {
  const marked = new Set(
    items
      .flatMap((item) => [item, ...item.children])
      .filter((item) => isIncluded(draft, item))
      .map(itemKey),
  );
  for (const target of targets) {
    for (const item of [target, ...target.children]) {
      if (included) marked.add(itemKey(item));
      else marked.delete(itemKey(item));
    }
    const parent = items.find((item) => item.children.includes(target));
    if (parent && included) marked.add(itemKey(parent));
  }
  return Object.fromEntries(
    Object.entries(draft).map(([key, entry]) => [key, { ...entry, is_visible: marked.has(key) }]),
  );
}

/** Swap an item with the included one before (-1) or after (1) it in its list. */
export function moveItem<T extends SelectionEntry>(
  draft: Record<string, T>,
  list: CuratableItem[],
  item: CuratableItem,
  delta: -1 | 1,
): Record<string, T> {
  const included = includedItems(draft, list);
  const neighbour = included[included.indexOf(item) + delta];
  if (!neighbour) return draft;
  const keys = Object.keys(draft)
    .filter((key) => draft[key]?.item_type === item.itemType)
    .sort((a, b) => (draft[a]?.sort_order ?? 0) - (draft[b]?.sort_order ?? 0));
  const from = keys.indexOf(itemKey(item));
  const to = keys.indexOf(itemKey(neighbour));
  keys[from] = itemKey(neighbour);
  keys[to] = itemKey(item);
  return Object.fromEntries(
    Object.entries(draft).map(([key, entry]) => {
      const position = keys.indexOf(key);
      return [key, position < 0 ? entry : { ...entry, sort_order: (position + 1) * 10 }];
    }),
  );
}
