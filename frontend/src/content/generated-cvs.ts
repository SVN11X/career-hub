/** Public site where cv-generator leaves its CVs. See docs/decisions/0012-show-generated-cvs.md. */
export const CV_SITE = "https://svn11x.github.io/cv-generator/";

export interface GeneratedCv {
  view_slug: string;
  display_name: string;
  cv_template: string;
  page_count: number;
  sha256: string;
  ats_passed: boolean;
  pdf: string | null;
  latex: string | null;
  pngs: string[];
  /** The same CV in other styles. Missing in sites made before the styles existed. */
  variants?: GeneratedCv[];
}

/** Slug of the view that holds the whole profile. */
export const FULL_PROFILE_SLUG = "default";

interface CvStyle {
  label: string;
  use: string;
}

/** The uses are general advice, not a rule of any employer. */
const CV_STYLES: Record<string, CvStyle> = {
  classic: { label: "Clásico", use: "Portales de empleo y empresas en Chile." },
  harvard: { label: "Harvard", use: "Consultoras, banca y postgrados." },
  engineeringresumes: {
    label: "Ingeniería",
    use: "Empresas tecnológicas e internacionales.",
  },
  moderncv: { label: "Moderno (A4)", use: "Postulaciones en Europa." },
  sb2nov: { label: "Compacto", use: "Cuando necesitas más contenido en menos espacio." },
  engineeringclassic: { label: "Ejecutivo", use: "Jefaturas y empresas tradicionales." },
  opal: { label: "Minimalista", use: "Startups y equipos de diseño o producto." },
};

export function cvStyle(template: string): CvStyle {
  return CV_STYLES[template] ?? { label: template, use: "" };
}

/** Every style of a CV, in the order of the list above. */
export function cvStyles(cv: GeneratedCv): GeneratedCv[] {
  const order = Object.keys(CV_STYLES);
  const rank = (template: string) => (order.indexOf(template) + 1 || order.length + 1);
  return [cv, ...(cv.variants ?? [])].sort((a, b) => rank(a.cv_template) - rank(b.cv_template));
}

/** The whole profile goes first. The others keep their order. */
export function splitFullProfile(cvs: GeneratedCv[]): {
  full: GeneratedCv | undefined;
  roles: GeneratedCv[];
} {
  return {
    full: cvs.find((cv) => cv.view_slug === FULL_PROFILE_SLUG),
    roles: cvs.filter((cv) => cv.view_slug !== FULL_PROFILE_SLUG),
  };
}

export interface CvManifest {
  generated_at: string;
  artifacts: GeneratedCv[];
}

/** Address of a CV file. The hash changes with each new CV, so an old saved copy is not shown. */
export function cvFileUrl(path: string, cv: Pick<GeneratedCv, "sha256">): string {
  return `${new URL(path, CV_SITE).href}?v=${cv.sha256.slice(0, 12)}`;
}

/** SQLite returns UTC times without a time zone, which the browser would read as local time. */
function utcTime(value: string): number {
  return Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
}

/** True when the profile was published to GitHub after these CVs were made. */
export function cvsAreBehind(
  generatedAt: string,
  snapshots: { mode: string; published_at: string }[],
): boolean {
  return snapshots.some(
    (s) => s.mode === "github" && utcTime(s.published_at) > utcTime(generatedAt),
  );
}
