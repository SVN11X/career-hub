import type { SkillCategory } from "../api/types";

export const SKILL_CATEGORIES: { value: SkillCategory; label: string }[] = [
  { value: "language", label: "Lenguaje" },
  { value: "framework", label: "Framework" },
  { value: "data", label: "Datos" },
  { value: "ai", label: "IA" },
  { value: "cloud", label: "Nube" },
  { value: "tool", label: "Herramienta" },
  { value: "soft", label: "Habilidad blanda" },
];

export function skillCategoryLabel(category: string): string {
  return SKILL_CATEGORIES.find((c) => c.value === category)?.label ?? category;
}
