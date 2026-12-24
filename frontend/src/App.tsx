import { useQuery } from "@tanstack/react-query";
import { Briefcase, Eye, GitCompareArrows, Layers, Upload, User } from "lucide-react";
import { useState } from "react";
import { api } from "./api/client";
import { ThemeToggle } from "./components/ThemeToggle";
import { ImportCenter } from "./pages/ImportCenter";
import { OpeningsBoard } from "./pages/OpeningsBoard";
import { PreviewPane } from "./pages/PreviewPane";
import { ProfileEditor } from "./pages/ProfileEditor";
import { SyncCenter } from "./pages/SyncCenter";
import { ViewBuilder } from "./pages/ViewBuilder";

type Screen = "editor" | "views" | "preview" | "sync" | "import" | "openings";

export function App() {
  const [screen, setScreen] = useState<Screen>("editor");

  const diffQuery = useQuery({
    queryKey: ["sync-diff"],
    queryFn: api.getSyncDiff,
    retry: 1,
  });

  const hasChanges = diffQuery.data?.has_changes ?? false;

  const navItems: { id: Screen; label: string; icon: typeof User; badge?: boolean }[] = [
    { id: "editor", label: "Perfil", icon: User },
    { id: "views", label: "Vistas", icon: Layers },
    { id: "preview", label: "Vista Previa", icon: Eye },
    { id: "sync", label: "Sync", icon: GitCompareArrows, badge: hasChanges },
    { id: "import", label: "Importar", icon: Upload },
    { id: "openings", label: "Ofertas", icon: Briefcase },
  ];

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 bg-[var(--paper)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <button
            type="button"
            onClick={() => setScreen("editor")}
            className="flex items-center gap-2 text-left"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]"
              aria-hidden="true"
            />
            <span className="text-sm font-bold tracking-tight text-[var(--ink)]">
              career-hub
            </span>
          </button>

          <nav
            className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-full)] border border-[var(--line)] bg-[var(--chip-bg)] p-1"
            aria-label="Navegación principal"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setScreen(item.id)}
                  className={`inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className="h-2 w-2 rounded-full bg-[var(--accent)]"
                      title="Cambios pendientes"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-4 sm:px-8">
        {screen === "editor" && <ProfileEditor />}
        {screen === "views" && <ViewBuilder />}
        {screen === "preview" && <PreviewPane />}
        {screen === "sync" && <SyncCenter />}
        {screen === "import" && <ImportCenter />}
        {screen === "openings" && <OpeningsBoard />}
      </main>
    </div>
  );
}

export default App;
