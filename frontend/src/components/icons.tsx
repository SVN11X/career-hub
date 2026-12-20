import {
  Award,
  Boxes,
  BrainCircuit,
  Briefcase,
  Cloud,
  Code2,
  Database,
  FileText,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Link2,
  Linkedin,
  Sparkles,
  Tags,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const SKILL_CATEGORY_ICONS: Record<string, LucideIcon> = {
  language: Code2,
  framework: Boxes,
  data: Database,
  ai: BrainCircuit,
  cloud: Cloud,
  tool: Wrench,
  soft: Users,
};

export function getSkillCategoryIcon(category: string): LucideIcon {
  return SKILL_CATEGORY_ICONS[category] ?? Sparkles;
}

export function getLinkIcon(linkKey: string): LucideIcon {
  const key = linkKey.toLowerCase();
  if (key.includes("github")) return Github;
  if (key.includes("linkedin")) return Linkedin;
  if (key.includes("portfolio") || key.includes("web")) return Globe;
  if (key.includes("learn") || key.includes("microsoft") || key.includes("other")) return Award;
  return Link2;
}

export const SECTION_ICONS: Record<string, LucideIcon> = {
  headline: Sparkles,
  about: FileText,
  identity: Link2,
  experience: Briefcase,
  experiences: Briefcase,
  achievement: TrendingUp,
  achievements: TrendingUp,
  project: FolderGit2,
  projects: FolderGit2,
  education: GraduationCap,
  certification: Award,
  certifications: Award,
  skill: Tags,
  skills: Tags,
};

export function getSectionIcon(sectionKey: string): LucideIcon {
  return SECTION_ICONS[sectionKey.toLowerCase()] ?? Sparkles;
}
