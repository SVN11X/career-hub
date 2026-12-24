import { loginProblem } from "../content/session";

export function Login() {
  const problem = loginProblem(window.location.search);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 bg-[var(--paper)] px-6 text-[var(--ink)]">
      <div className="space-y-2">
        <h1 className="text-[length:var(--text-xl)] font-bold">career-hub</h1>
        <p className="text-sm text-[var(--muted)]">
          Tu perfil, tus vistas de CV y tus ofertas. Solo entra la cuenta autorizada.
        </p>
      </div>
      {problem && (
        <p
          role="alert"
          className="rounded-[var(--radius-s)] border border-[var(--bad)] bg-[var(--bad-bg)] px-4 py-3 text-sm text-[var(--bad)]"
        >
          {problem}
        </p>
      )}
      <a href="/auth/login" className="std-btn-primary">
        Entrar con Google
      </a>
    </main>
  );
}
