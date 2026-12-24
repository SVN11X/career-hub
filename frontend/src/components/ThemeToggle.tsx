import { useEffect, useState } from "react";

type ThemeChoice = "light" | "paper" | "dark";

const STORAGE_KEY = "career-hub-theme";

function readInitialTheme(): ThemeChoice {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "paper" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const SWATCHES: { value: ThemeChoice; label: string; dot: string }[] = [
  { value: "light", label: "Claro", dot: "#ffffff" },
  { value: "paper", label: "Papel", dot: "#ebe6d5" },
  { value: "dark", label: "Oscuro", dot: "#151516" },
];

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeChoice>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  return (
    <div
      className="inline-flex items-center gap-1 rounded-[var(--radius-full)] border border-[var(--line)] bg-[var(--chip-bg)] p-1"
      role="group"
      aria-label="Selector de tema"
    >
      {SWATCHES.map((opt) => {
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => setTheme(opt.value)}
            title={`Tema ${opt.label}`}
            className={`inline-flex min-h-[2rem] items-center gap-1.5 rounded-[var(--radius-full)] px-2.5 text-xs font-semibold transition-colors ${
              active
                ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full border border-black/25"
              style={{ backgroundColor: opt.dot }}
              aria-hidden="true"
            />
            <span className="hidden lg:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
