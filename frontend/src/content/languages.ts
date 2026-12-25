import type { LanguageLevel, ProfileLanguage } from "../api/types";

export const LANGUAGE_LEVELS: { value: LanguageLevel; label: string }[] = [
  { value: "native", label: "Nativo" },
  { value: "C2", label: "C2 (dominio)" },
  { value: "C1", label: "C1 (avanzado)" },
  { value: "B2", label: "B2 (intermedio alto)" },
  { value: "B1", label: "B1 (intermedio)" },
  { value: "A2", label: "A2 (básico)" },
  { value: "A1", label: "A1 (inicial)" },
];

/** As the CV writes it. */
export function languageText({ name, level }: ProfileLanguage): string {
  return `${name}: ${level === "native" ? "Nativo" : level}`;
}

/** Rows without a name are left out. */
export function cleanLanguages(languages: ProfileLanguage[]): ProfileLanguage[] {
  return languages
    .map((language) => ({ ...language, name: language.name.trim() }))
    .filter((language) => language.name);
}
