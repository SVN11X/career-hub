import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "./useDialog";

export interface Confirmation {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  request: Confirmation | null;
  onClose: () => void;
}

export function ConfirmDialog({ request, onClose }: ConfirmDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialog(panelRef, request !== null, onClose);

  if (!request) return null;

  // In the body, so the spacing of the page does not move it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        className="std-card w-full max-w-md space-y-4 p-6 text-[var(--ink)] focus:outline-none"
      >
        <h2 id={`${id}-title`} className="break-words text-base font-semibold">
          {request.title}
        </h2>
        <p id={`${id}-message`} className="break-words text-sm text-[var(--muted)]">
          {request.message}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="std-btn-secondary !min-h-[var(--target-min)]"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              request.onConfirm();
            }}
            className="std-btn-danger !min-h-[var(--target-min)]"
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
