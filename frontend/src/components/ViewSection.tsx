import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import {
  type CuratableItem,
  includedItems,
  isIncluded,
  isWholeDraft,
  itemKey,
  sortByDraft,
} from "../content/view-draft";

// Shorter lists fit in one look, so they need no filter.
const LONG_LIST = 8;

type Draft = Parameters<typeof isIncluded>[0];

interface ViewSectionProps {
  label: string;
  items: CuratableItem[];
  draft: Draft;
  open: boolean;
  onToggleOpen: () => void;
  onInclude: (targets: CuratableItem[], included: boolean) => void;
  onMove: (list: CuratableItem[], item: CuratableItem, delta: -1 | 1) => void;
}

/** One section of a view: closed it says what the CV has, open it lets the owner change it. */
export function ViewSection({ label, items, draft, open, onToggleOpen, ...actions }: ViewSectionProps) {
  const panelId = useId();
  const included = includedItems(draft, items);

  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggleOpen}
          className="flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)] active:bg-[var(--line)] sm:px-6"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-base font-semibold text-[var(--ink)]">{label}</span>
              <span className="text-xs font-normal tracking-normal text-[var(--muted)]">
                {included.length} de {items.length}
              </span>
            </span>
            {!open && (
              <span className="mt-0.5 block truncate text-sm font-normal tracking-normal text-[var(--muted)]">
                {included.map((item) => item.title).join(", ") || "Nada en esta vista"}
              </span>
            )}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div id={panelId} hidden={!open}>
        {open && <SectionItems label={label} items={items} draft={draft} {...actions} />}
      </div>
    </section>
  );
}

function SectionItems({
  label,
  items,
  draft,
  onInclude,
  onMove,
}: Omit<ViewSectionProps, "open" | "onToggleOpen">) {
  const [filter, setFilter] = useState("");
  const [ordering, setOrdering] = useState(false);
  const [openParent, setOpenParent] = useState<string | null>(null);

  const text = filter.trim().toLowerCase();
  const matches = (item: CuratableItem) =>
    [item.title, ...item.skillNames].some((value) => value.toLowerCase().includes(text));
  const long = items.reduce((total, item) => total + 1 + item.children.length, 0) > LONG_LIST;
  const included = includedItems(draft, items);
  const canOrder =
    !text &&
    !isWholeDraft(draft) &&
    [items, ...items.map((item) => item.children)].some(
      (list) => includedItems(draft, list).length > 1,
    );

  // A row keeps its place when it is removed, so the list does not jump under the pointer.
  const rows = (list: CuratableItem[]) => sortByDraft(draft, list);

  const row = (item: CuratableItem, list: CuratableItem[]) => {
    const siblings = includedItems(draft, list);
    const position = siblings.indexOf(item);
    const checked = position >= 0;
    return (
      <div className="flex items-start gap-2">
        <label className="flex min-h-[var(--target-min)] min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-[var(--radius-s)] px-2 py-2.5 hover:bg-[var(--surface-subtle)]">
          <input
            type="checkbox"
            checked={checked}
            onChange={() => onInclude([item], !checked)}
            className="mt-1 shrink-0"
          />
          <span className="min-w-0 break-words text-sm">
            <span className={checked ? "text-[var(--ink)]" : "text-[var(--muted)]"}>
              {item.title}
            </span>
            {item.subtitle && (
              <span className="block text-xs text-[var(--muted)]">{item.subtitle}</span>
            )}
          </span>
        </label>
        {canOrder && ordering && checked && siblings.length > 1 && (
          <span className="flex shrink-0 items-center py-1">
            <button
              type="button"
              disabled={position === 0}
              onClick={() => onMove(list, item, -1)}
              aria-label={`Subir ${item.title}`}
              className="std-btn-icon"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={position === siblings.length - 1}
              onClick={() => onMove(list, item, 1)}
              aria-label={`Bajar ${item.title}`}
              className="std-btn-icon"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
    );
  };

  const visible = rows(items).filter(
    (item) => !text || matches(item) || item.children.some(matches),
  );

  return (
    <div className="px-2 pb-5 sm:px-4">
      {(long || canOrder) && (
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 px-2 pb-3">
          {long && (
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Buscar por nombre o skill"
              aria-label={`Buscar en ${label}`}
              className="std-input sm:!w-64"
            />
          )}
          {long && !text && (
            <>
              <button
                type="button"
                disabled={included.length === items.length}
                onClick={() => onInclude(items, true)}
                className="std-btn-quiet"
              >
                Marcar todo
              </button>
              <button
                type="button"
                disabled={included.length === 0}
                onClick={() => onInclude(items, false)}
                className="std-btn-quiet"
              >
                Quitar todo
              </button>
            </>
          )}
          {canOrder && (
            <button
              type="button"
              aria-pressed={ordering}
              onClick={() => setOrdering(!ordering)}
              className={`std-btn-quiet ${ordering ? "!bg-[var(--surface-subtle)] !text-[var(--ink)]" : ""}`}
            >
              Cambiar orden
            </button>
          )}
        </div>
      )}
      {visible.length === 0 && (
        <p className="px-2 py-4 text-sm text-[var(--muted)]">
          Nada coincide con "{filter.trim()}". Prueba con otra palabra.
        </p>
      )}
      <ul>
        {visible.map((item) => {
          const key = itemKey(item);
          const children = rows(item.children).filter((child) => !text || matches(child));
          const childrenOpen = Boolean(text) || openParent === key;
          return (
            <li key={key}>
              {row(item, items)}
              {children.length > 0 && isIncluded(draft, item) && (
                <div className="pl-8">
                  {!text && (
                    <button
                      type="button"
                      aria-expanded={childrenOpen}
                      onClick={() => setOpenParent(childrenOpen ? null : key)}
                      className="std-btn-quiet"
                    >
                      {includedItems(draft, item.children).length} de {item.children.length} logros
                      <span className="sr-only">de {item.title}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${childrenOpen ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                  {childrenOpen && (
                    <ul className="border-l border-[var(--line)] pl-2">
                      {children.map((child) => (
                        <li key={itemKey(child)}>{row(child, item.children)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
