export type OpeningBand = "priority" | "normal" | "selective" | "old";
export type OpeningStatus = "new" | "reviewed" | "applied" | "discarded";

export interface Opening {
  id: string;
  company: string;
  title: string;
  url: string;
  score: number;
  status: OpeningStatus;
  status_changed_at: string | null;
  is_active: boolean;
  first_seen_at: string;
  last_seen_at: string;
  published_at: string | null;
  age_days: number;
  band: OpeningBand;
  renewed: boolean;
  possibly_closed: boolean;
  description: string;
  location: string;
  modality: string;
  seniority: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  matched_skills: string[];
  missing_keywords: string[];
  components: Record<string, number>;
  recommended_view: string | null;
  disqualified_reason: string | null;
}

export const MIN_SCORE = 55;
export const HIGH_SCORE = 75;
export const FOLLOW_UP_DAYS = 10;
const TODAY_LIMIT = 5;

export const BAND_LABELS: Record<OpeningBand, string> = {
  priority: "Muy reciente",
  normal: "Reciente",
  selective: "Lleva tiempo",
  old: "Antigua",
};

export const STATUS_LABELS: Record<OpeningStatus, string> = {
  new: "Sin revisar",
  reviewed: "Revisada",
  applied: "Postulé",
  discarded: "Descartada",
};

export const MODALITY_LABELS: Record<string, string> = {
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
  unknown: "Modalidad no indicada",
};

export const SENIORITY_LABELS: Record<string, string> = {
  no_experience: "Sin experiencia",
  junior: "Junior",
  semi_senior: "Semi senior",
  senior: "Senior",
  expert: "Experto",
};

// The order and the points of each part come from job-hunter.
export const COMPONENTS: { key: string; label: string; max: number }[] = [
  { key: "skills", label: "Skills en común", max: 40 },
  { key: "title", label: "Cargo buscado", max: 25 },
  { key: "proficiency", label: "Tu nivel en esas skills", max: 15 },
  { key: "modality_location", label: "Modalidad y lugar", max: 12 },
  { key: "freshness", label: "Fecha de publicación", max: 8 },
];

const BAND_ORDER: OpeningBand[] = ["priority", "normal", "selective", "old"];

export interface OpeningFilters {
  text: string;
  minScore: number;
  maxAge: number | null;
  modality: string;
  seniority: string;
  withSalary: boolean;
  status: "pending" | "all" | OpeningStatus;
}

export const DEFAULT_FILTERS: OpeningFilters = {
  text: "",
  minScore: 0,
  maxAge: null,
  modality: "",
  seniority: "",
  withSalary: false,
  status: "pending",
};

export interface ActiveFilter {
  key: keyof OpeningFilters;
  label: string;
}

/** The filters that differ from the default, in the order of the form. Each one is removed on its own. */
export function activeFilters(filters: OpeningFilters): ActiveFilter[] {
  const labels: Record<keyof OpeningFilters, string> = {
    text: `"${filters.text.trim()}"`,
    status:
      filters.status === "pending" || filters.status === "all"
        ? "Todas, también las cerradas"
        : STATUS_LABELS[filters.status],
    minScore: `${filters.minScore} puntos o más`,
    maxAge: `Hasta ${filters.maxAge} días`,
    modality: MODALITY_LABELS[filters.modality] ?? filters.modality,
    seniority: SENIORITY_LABELS[filters.seniority] ?? filters.seniority,
    withSalary: "Con sueldo publicado",
  };
  return (Object.keys(labels) as (keyof OpeningFilters)[])
    .filter((key) => (key === "text" ? filters.text.trim() !== "" : filters[key] !== DEFAULT_FILTERS[key]))
    .map((key) => ({ key, label: labels[key] }));
}

/** Says which opening changed and to what, so the owner need not remember which one was open. */
export function statusSaved(opening: Pick<Opening, "title" | "company">, status: OpeningStatus): string {
  return `${opening.title}, de ${opening.company}, quedó como: ${STATUS_LABELS[status]}.`;
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function isViable(opening: Opening): boolean {
  if (opening.possibly_closed) return false;
  if (opening.band === "old" && !opening.renewed) return false;
  const late = opening.band === "selective" || opening.band === "old";
  return opening.score >= (late ? HIGH_SCORE : MIN_SCORE);
}

/** The best openings nobody reviewed yet: the newest group first, then the highest score. */
export function pickForToday(openings: Opening[]): Opening[] {
  return openings
    .filter((o) => o.status === "new" && isViable(o))
    .sort(
      (a, b) => BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band) || b.score - a.score,
    )
    .slice(0, TODAY_LIMIT);
}

export function filterOpenings(openings: Opening[], filters: OpeningFilters): Opening[] {
  const words = normalize(filters.text).split(/\s+/).filter(Boolean);
  return openings
    .filter((o) => {
      if (filters.status === "pending") {
        if (o.possibly_closed || o.status === "applied" || o.status === "discarded") return false;
      } else if (filters.status !== "all" && o.status !== filters.status) {
        return false;
      }
      if (o.score < filters.minScore) return false;
      if (filters.maxAge !== null && o.age_days > filters.maxAge) return false;
      if (filters.modality && o.modality !== filters.modality) return false;
      if (filters.seniority && o.seniority !== filters.seniority) return false;
      if (filters.withSalary && o.salary_min === null && o.salary_max === null) return false;
      const haystack = normalize(
        [
          o.title,
          o.company,
          o.location,
          o.description,
          ...o.matched_skills,
          ...o.missing_keywords,
        ].join(" "),
      );
      return words.every((word) => haystack.includes(word));
    })
    .sort((a, b) => b.score - a.score || a.age_days - b.age_days);
}

export interface Demand {
  total: number;
  have: [string, number][];
  missing: [string, number][];
}

function count(lists: string[][]): [string, number][] {
  const totals = new Map<string, number>();
  for (const name of lists.flatMap((list) => [...new Set(list)])) {
    totals.set(name, (totals.get(name) ?? 0) + 1);
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
}

/** Technologies asked for by the open openings that fit the profile. */
export function technologyDemand(openings: Opening[]): Demand {
  const fitting = openings.filter((o) => !o.possibly_closed && o.score >= MIN_SCORE);
  return {
    total: fitting.length,
    have: count(fitting.map((o) => o.matched_skills)),
    missing: count(fitting.map((o) => o.missing_keywords)),
  };
}

export function daysSince(date: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / 86_400_000));
}

/** Applications in the order they were sent, the oldest first. */
export function applications(
  openings: Opening[],
  now: Date,
): { opening: Opening; days: number; followUp: boolean }[] {
  return openings
    .filter((o) => o.status === "applied")
    .map((opening) => {
      const days = daysSince(opening.status_changed_at ?? opening.last_seen_at, now);
      return { opening, days, followUp: days >= FOLLOW_UP_DAYS };
    })
    .sort((a, b) => b.days - a.days);
}

export function daysText(days: number): string {
  if (days === 0) return "hoy";
  return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

export function salaryText(opening: Opening): string | null {
  const values = [opening.salary_min, opening.salary_max].filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  const amounts = [...new Set(values)].map((v) => v.toLocaleString("es-CL"));
  return `${opening.salary_currency ?? ""} ${amounts.join(" a ")}`.trim();
}
