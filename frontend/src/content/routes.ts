export type Screen = "editor" | "views" | "preview" | "cvs" | "sync" | "import" | "openings";
export type ProfileSection =
  | "bio"
  | "experiences"
  | "projects"
  | "education"
  | "certifications"
  | "skills";

export interface Route {
  screen: Screen;
  section: ProfileSection;
}

const SCREEN_SLUGS: Record<Screen, string> = {
  editor: "perfil",
  views: "vistas",
  preview: "vista-previa",
  cvs: "cv-generados",
  sync: "publicar",
  import: "importar",
  openings: "ofertas",
};

export const PROFILE_SECTIONS: { id: ProfileSection; slug: string; label: string }[] = [
  { id: "bio", slug: "datos", label: "Datos personales" },
  { id: "experiences", slug: "cargos", label: "Cargos" },
  { id: "projects", slug: "proyectos", label: "Proyectos" },
  { id: "education", slug: "educacion", label: "Educación" },
  { id: "certifications", slug: "certificaciones", label: "Certificaciones" },
  { id: "skills", slug: "skills", label: "Skills" },
];

/** The screen an address names, or null when it names none. */
export function parseRoute(hash: string): Route | null {
  const [screenSlug, sectionSlug] = hash.replace(/^#/, "").split("/");
  const screen = (Object.keys(SCREEN_SLUGS) as Screen[]).find(
    (id) => SCREEN_SLUGS[id] === screenSlug,
  );
  if (!screen) return null;
  const section = PROFILE_SECTIONS.find((s) => s.slug === sectionSlug)?.id ?? "bio";
  return { screen, section: screen === "editor" ? section : "bio" };
}

export function routeHash({ screen, section }: Route): string {
  const slug = PROFILE_SECTIONS.find((s) => s.id === section)?.slug;
  return `#${SCREEN_SLUGS[screen]}${screen === "editor" ? `/${slug}` : ""}`;
}
