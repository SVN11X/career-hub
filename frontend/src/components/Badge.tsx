import type { ReactNode } from "react";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--surface-subtle)] text-[var(--ink)] border-transparent",
  success:
    "bg-[var(--good-bg)] text-[var(--good)] border-[var(--good)]/30",
  warning:
    "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn)]/30",
  danger:
    "bg-[var(--bad-bg)] text-[var(--bad)] border-[var(--bad)]/30",
  info:
    "bg-[var(--surface-subtle)] text-[var(--accent)] border-[var(--accent)]/35",
};

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = "neutral", className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[var(--radius-full)] border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
