/** Public site where cv-generator leaves its CVs. See docs/decisions/0012-show-generated-cvs.md. */
export const CV_SITE = "https://svn11x.github.io/cv-generator/";

export interface GeneratedCv {
  view_slug: string;
  display_name: string;
  page_count: number;
  sha256: string;
  ats_passed: boolean;
  pdf: string | null;
  latex: string | null;
  pngs: string[];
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
