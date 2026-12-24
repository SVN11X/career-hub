import { X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ConfirmDialog, type Confirmation } from "./ConfirmDialog";
import { useDialog } from "./useDialog";
import { useLeaveWarning } from "./useLeaveWarning";

interface DrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** The values of the form as text. Closing asks first when they changed. */
  draft?: string;
  footer?: ReactNode | ((requestClose: () => void) => ReactNode);
  children: ReactNode;
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  draft,
  footer,
  children,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [initialDraft, setInitialDraft] = useState(draft);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setInitialDraft(draft);
  }
  const unsaved = open && draft !== initialDraft;

  const requestClose = () => {
    if (!unsaved) {
      onClose();
      return;
    }
    setConfirmation({
      title: "¿Descartar los cambios?",
      message: "Lo que escribiste en este formulario no se ha guardado.",
      confirmLabel: "Descartar cambios",
      onConfirm: onClose,
    });
  };

  useDialog(panelRef, open, requestClose);
  useLeaveWarning(unsaved);

  if (!open) return null;

  // In the body, so the spacing of the page does not move it.
  return createPortal(
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-black/45"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          className="flex h-full w-full max-w-xl flex-col border-l border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] px-6 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-[var(--muted)]">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={requestClose}
              className="std-btn-icon"
              aria-label="Cerrar panel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && (
            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--paper)] px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5">
              {typeof footer === "function" ? footer(requestClose) : footer}
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </>,
    document.body,
  );
}
