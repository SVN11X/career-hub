import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';

// The last one is on top and is the only one that answers to the keyboard.
const openDialogs: HTMLElement[] = [];

/** Keep the focus inside an open dialog, close it with Escape and give the focus back. */
export function useDialog(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const previous = document.activeElement;
    // A field with autoFocus inside the dialog keeps the focus.
    if (!panel.contains(previous)) panel.focus();
    openDialogs.push(panel);

    const onKeyDown = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== panel) return;
      if (e.key === "Escape") {
        // One key press closes one dialog, not the one below it too.
        e.stopImmediatePropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0,
      );
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !panel.contains(active);
      if (e.shiftKey && (outside || active === first || active === panel)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      openDialogs.splice(openDialogs.indexOf(panel), 1);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open, panelRef]);
}
