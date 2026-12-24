export interface SessionInfo {
  hosted: boolean;
  email: string | null;
}

export function needsLogin(session: SessionInfo): boolean {
  return session.hosted && session.email === null;
}

/** The message after a refused login, or null. */
export function loginProblem(search: string): string | null {
  return new URLSearchParams(search).get("login") === "rechazado"
    ? "No se pudo entrar. Usa la cuenta de Google autorizada y vuelve a intentarlo."
    : null;
}
