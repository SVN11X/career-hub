const ACHIEVEMENT_DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;

export const ACHIEVEMENT_DATE_ERROR = "Usa el formato AAAA-MM o AAAA-MM-DD.";
export const LOG_ACHIEVEMENT_DISABLED_HINT =
  "Marca una experiencia como actual para registrar logros en un clic.";

export function isValidAchievementDate(value: string): boolean {
  const text = value.trim();
  return text === "" || ACHIEVEMENT_DATE_PATTERN.test(text);
}

export function currentMonth(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

export function pickCurrentExperience<T extends { is_current: boolean; start_date: string }>(
  experiences: T[],
): T | undefined {
  const current = experiences.filter((e) => e.is_current);
  return current.reduce<T | undefined>(
    (latest, e) => (latest === undefined || e.start_date > latest.start_date ? e : latest),
    undefined,
  );
}
