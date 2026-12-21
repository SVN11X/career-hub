// Link keys shared with career-orchestrator and cv-generator. See docs/decisions/0002-profile-link-keys.md.

export interface ProfileLinkField {
  key: string;
  label: string;
}

export const MAIN_LINK_FIELDS: ProfileLinkField[] = [
  { key: "linkedin", label: "LinkedIn" },
  { key: "github", label: "GitHub" },
  { key: "portfolio", label: "Portafolio" },
];

export const MORE_LINK_FIELDS: ProfileLinkField[] = [
  { key: "microsoft_learn", label: "Microsoft Learn" },
  { key: "kaggle", label: "Kaggle" },
  { key: "huggingface", label: "Hugging Face" },
  { key: "orcid", label: "ORCID" },
  { key: "google_scholar", label: "Google Scholar" },
  { key: "other", label: "Otro enlace" },
];

export const MAIN_LINKS_HINT = "Aparecen en el encabezado de tu CV.";
export const MORE_LINKS_SUMMARY = "Más perfiles (opcional)";
export const MORE_LINKS_HINT =
  "ORCID y Google Scholar también salen en tu CV. Microsoft Learn, Kaggle y Hugging Face solo salen en el README de tu perfil de GitHub.";

export const LINK_URL_ERROR = "Escribe la dirección completa, por ejemplo https://github.com/usuario.";
export const LINKS_INVALID_TOAST = "Revisa los enlaces marcados antes de guardar.";

export function isValidLinkUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

const LABELS = new Map(
  [...MAIN_LINK_FIELDS, ...MORE_LINK_FIELDS].map((field) => [field.key, field.label]),
);

export function profileLinkLabel(key: string): string {
  return LABELS.get(key) ?? key;
}
