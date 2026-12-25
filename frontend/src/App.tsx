import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, Eye, GitCompareArrows, Layers, LogOut, Upload, User } from "lucide-react";
import { useEffect, useState } from "react";
import { api, SESSION_ENDED } from "./api/client";
import { SESSION_KEY, signOut, useSession } from "./api/session";
import { ConfirmDialog, type Confirmation } from "./components/ConfirmDialog";
import { OfflineNotice } from "./components/OfflineNotice";
import { ThemeToggle } from "./components/ThemeToggle";
import { hasUnsavedChanges } from "./components/useLeaveWarning";
import { parseRoute, type Route, routeHash, type Screen } from "./content/routes";
import { needsLogin } from "./content/session";
import { GeneratedCvs } from "./pages/GeneratedCvs";
import { ImportCenter } from "./pages/ImportCenter";
import { Login } from "./pages/Login";
import { OpeningsBoard } from "./pages/OpeningsBoard";
import { PreviewPane } from "./pages/PreviewPane";
import { ProfileEditor } from "./pages/ProfileEditor";
import { SyncCenter } from "./pages/SyncCenter";
import { ViewBuilder } from "./pages/ViewBuilder";

const PREVIEW_TABS: { id: Screen; label: string }[] = [
  { id: "preview", label: "Vista previa" },
  { id: "cvs", label: "CV generados" },
];

const PHONE = "(max-width: 639px)";

function currentRoute(): Route {
  return (
    parseRoute(window.location.hash) ?? {
      screen: window.matchMedia(PHONE).matches ? "openings" : "editor",
      section: "bio",
    }
  );
}

export function App() {
  const queryClient = useQueryClient();
  const session = useSession();
  const hosted = session.data?.hosted ?? false;

  useEffect(() => {
    const showLogin = () => void queryClient.invalidateQueries({ queryKey: SESSION_KEY });
    window.addEventListener(SESSION_ENDED, showLogin);
    return () => window.removeEventListener(SESSION_ENDED, showLogin);
  }, [queryClient]);

  useEffect(() => {
    if (hosted && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err: unknown) => {
        console.error("The app will not open without signal.", err);
      });
    }
  }, [hosted]);

  if (session.isPending) {
    return (
      <p role="status" className="p-8 text-center text-sm text-[var(--muted)]">
        Abriendo career-hub...
      </p>
    );
  }
  if (session.isError) {
    return (
      <div role="alert" className="mx-auto max-w-md space-y-4 p-8 text-sm">
        <p>No se pudo conectar con career-hub. Revisa tu conexión.</p>
        <button
          type="button"
          className="std-btn-primary"
          disabled={session.isFetching}
          onClick={() => void session.refetch()}
        >
          Reintentar
        </button>
      </div>
    );
  }
  return needsLogin(session.data) ? <Login /> : <Workspace hosted={hosted} />;
}

function Workspace({ hosted }: { hosted: boolean }) {
  const [route, setRoute] = useState<Route>(currentRoute);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { screen } = route;
  const menuScreen = screen === "cvs" ? "preview" : screen;

  const diffQuery = useQuery({
    queryKey: ["sync-diff"],
    queryFn: api.getSyncDiff,
    retry: 1,
  });

  const hasChanges = diffQuery.data?.has_changes ?? false;

  const navItems: {
    id: Screen;
    label: string;
    phoneLabel?: string;
    icon: typeof User;
    badge?: boolean;
  }[] = [
    { id: "editor", label: "Perfil", icon: User },
    { id: "views", label: "Vistas", icon: Layers },
    { id: "preview", label: "Vista previa", phoneLabel: "Previa", icon: Eye },
    { id: "sync", label: "Publicar", icon: GitCompareArrows, badge: hasChanges },
    { id: "import", label: "Importar", icon: Upload },
    { id: "openings", label: "Ofertas", icon: Briefcase },
  ];
  const phoneItems = [...navItems.slice(-1), ...navItems.slice(0, -1)];

  // Links and the Back button both arrive here, after the address has changed.
  useEffect(() => {
    const onHashChange = () => {
      const next = currentRoute();
      if (routeHash(next) === routeHash(route)) return;
      if (!hasUnsavedChanges()) {
        setRoute(next);
        return;
      }
      const target = window.location.hash || window.location.pathname;
      window.history.pushState(null, "", routeHash(route));
      setConfirmation({
        title: "¿Salir sin guardar?",
        message: "Esta pantalla tiene cambios sin guardar.",
        confirmLabel: "Salir sin guardar",
        onConfirm: () => {
          window.history.pushState(null, "", target);
          setRoute(next);
        },
      });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [route]);

  const screenLabel = [...navItems, ...PREVIEW_TABS].find((item) => item.id === screen)?.label;
  useEffect(() => {
    document.title = `${screenLabel} | career-hub`;
    window.scrollTo(0, 0);
  }, [screenLabel]);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 bg-[var(--paper)]/92 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
          <a
            href={routeHash({ screen: "editor", section: "bio" })}
            className="flex min-h-9 items-center gap-2"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]"
              aria-hidden="true"
            />
            <span className="text-sm font-bold tracking-tight text-[var(--ink)]">
              career-hub
            </span>
          </a>

          <nav
            className="hidden flex-wrap items-center gap-1 rounded-[var(--radius-full)] border border-[var(--line)] bg-[var(--chip-bg)] p-1 sm:inline-flex"
            aria-label="Navegación principal"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = menuScreen === item.id;
              return (
                <a
                  key={item.id}
                  href={routeHash({ screen: item.id, section: "bio" })}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3 text-xs font-semibold transition-colors sm:text-sm ${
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
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            {hosted && (
              <button
                type="button"
                className="std-btn-icon"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                onClick={() => {
                  signOut().catch(() => window.location.reload());
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-4 sm:px-8 sm:pb-20">
        <OfflineNotice />
        {screen === "editor" && <ProfileEditor section={route.section} />}
        {screen === "views" && <ViewBuilder />}
        {menuScreen === "preview" && (
          <nav aria-label="Secciones de Vista previa" className="mb-6 flex flex-wrap gap-1">
            {PREVIEW_TABS.map(({ id, label }) => {
              const active = screen === id;
              return (
                <a
                  key={id}
                  href={routeHash({ screen: id, section: "bio" })}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[var(--target-min)] items-center rounded-[var(--radius-full)] px-4 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  }`}
                >
                  {label}
                </a>
              );
            })}
          </nav>
        )}
        {screen === "preview" && <PreviewPane />}
        {screen === "cvs" && <GeneratedCvs />}
        {screen === "sync" && <SyncCenter />}
        {screen === "import" && <ImportCenter />}
        {screen === "openings" && <OpeningsBoard />}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-[var(--line)] bg-[var(--paper)] pb-[env(safe-area-inset-bottom)] sm:hidden"
        aria-label="Navegación principal"
      >
        {phoneItems.map((item) => {
          const Icon = item.icon;
          const active = menuScreen === item.id;
          return (
            <a
              key={item.id}
              href={routeHash({ screen: item.id, section: "bio" })}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[3.5rem] min-w-0 flex-col items-center justify-center gap-1 text-xs tracking-tight ${
                active ? "font-bold text-[var(--ink)]" : "font-medium text-[var(--muted)]"
              }`}
            >
              {active && (
                <span
                  className="absolute inset-x-3 top-0 h-0.5 bg-[var(--accent)]"
                  aria-hidden="true"
                />
              )}
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.phoneLabel ?? item.label}
              {item.badge && (
                <span className="absolute right-3 top-2 h-2 w-2 rounded-full bg-[var(--accent)]">
                  <span className="sr-only">Cambios pendientes</span>
                </span>
              )}
            </a>
          );
        })}
      </nav>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

export default App;
