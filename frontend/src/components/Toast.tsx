import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useEffect, useRef } from "react";

const SUCCESS_MS = 6000;

export interface ToastMessage {
  tone: "success" | "error";
  text: string;
}

interface ToastProps {
  message: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    if (message?.tone !== "success") return;
    const timer = setTimeout(() => dismissRef.current(), SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  const isSuccess = message.tone === "success";
  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className={`fixed inset-x-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-[60] mx-auto flex max-w-lg items-center justify-between rounded-[var(--radius-s)] border px-4 py-2.5 text-sm font-medium ${
        isSuccess
          ? "border-[var(--good)]/50 bg-[var(--good-bg)] text-[var(--good)]"
          : "border-[var(--bad)]/50 bg-[var(--bad-bg)] text-[var(--bad)]"
      }`}
    >
      <div className="flex items-center gap-2">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{message.text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-4 inline-flex min-h-8 min-w-8 items-center justify-center rounded hover:bg-black/10"
        aria-label="Cerrar notificación"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
