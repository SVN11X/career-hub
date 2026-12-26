interface LoadingListProps {
  label: string;
  rows?: number;
}

/** The shape of the list that is about to appear, at rest. A screen reader hears only the label. */
export function LoadingList({ label, rows = 3 }: LoadingListProps) {
  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-[var(--muted)]">
        {label}
      </p>
      <ul aria-hidden="true" className="space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="std-card flex items-start gap-4 p-4">
            <span className="h-10 w-10 shrink-0 rounded-[var(--radius-s)] bg-[var(--surface-subtle)]" />
            <span className="flex-1 space-y-2.5">
              <span className="block h-4 w-2/3 rounded-[var(--radius-s)] bg-[var(--surface-subtle)]" />
              <span className="block h-3 w-1/2 rounded-[var(--radius-s)] bg-[var(--surface-subtle)]" />
              <span className="block h-5 w-28 rounded-[var(--radius-full)] bg-[var(--surface-subtle)]" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
