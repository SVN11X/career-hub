import { AlertCircle, CheckCircle2, X } from "lucide-react";

export interface ToastMessage {
  tone: "success" | "error";
  text: string;
}

interface ToastProps {
  message: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  if (!message) return null;

  const isSuccess = message.tone === "success";
  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className={`mb-4 flex items-center justify-between rounded-[var(--radius-s)] border px-4 py-2.5 text-sm font-medium ${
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
        className="ml-4 rounded p-1 hover:bg-black/10"
        aria-label="Cerrar notificación"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
