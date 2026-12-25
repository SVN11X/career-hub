import type { ContractAchievementV1, ContractTargetViewV1, ProfileContractV1 } from "../api/types";

type ViewItems = Pick<
  ProfileContractV1,
  "experiences" | "projects" | "education" | "certifications" | "skills_catalog"
>;

function orderByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const index = new Map(ids.map((id, position) => [id, position]));
  return items
    .filter((item) => index.has(item.id))
    .sort((a, b) => (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0));
}

/** A view without a selection means the whole profile, as in cv-generator. */
export function isWholeProfile(view: Pick<ContractTargetViewV1, "include_ids">): boolean {
  return view.include_ids.length === 0;
}

/** What the CV of a view contains, in order. */
export function viewItems(contract: ViewItems, view: ContractTargetViewV1): ViewItems {
  if (isWholeProfile(view)) {
    return {
      ...contract,
      projects: contract.projects.filter((p) => p.status !== "archived"),
      certifications: contract.certifications.filter((c) => c.status !== "expired"),
    };
  }
  const ids = view.include_ids_by_type;
  const withAchievements = <T extends { achievements: ContractAchievementV1[] }>(item: T): T => ({
    ...item,
    achievements: orderByIds(item.achievements, ids.achievements),
  });
  return {
    experiences: orderByIds(contract.experiences, ids.experiences).map(withAchievements),
    projects: orderByIds(contract.projects, ids.projects).map(withAchievements),
    education: orderByIds(contract.education, ids.education),
    certifications: orderByIds(contract.certifications, ids.certifications),
    skills_catalog: orderByIds(contract.skills_catalog, ids.skills),
  };
}
