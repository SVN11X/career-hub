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
