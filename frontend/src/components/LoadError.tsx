interface LoadErrorProps {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}

export function LoadError({ message, retrying, onRetry }: LoadErrorProps) {
  return (
    <div
      role="alert"
      className="space-y-4 rounded-[var(--radius-m)] border border-[var(--bad)] bg-[var(--bad-bg)] p-6 text-sm text-[var(--bad)]"
    >
      <p>{message}</p>
      <button type="button" className="std-btn-secondary" disabled={retrying} onClick={onRetry}>
        {retrying ? "Conectando..." : "Reintentar"}
      </button>
    </div>
  );
}
