export type SkillCategory =
  | "language"
  | "cloud"
  | "data"
  | "ai"
  | "framework"
  | "tool"
  | "soft";

export type ProjectStatus = "active" | "completed" | "archived";
export type CertificationStatus = "active" | "in_progress" | "expired";
export type CertificationCost = "paid" | "free";
export type ViewItemType =
  | "experience"
  | "achievement"
  | "project"
  | "education"
  | "certification"
  | "skill";
export type ChangeType = "added" | "modified" | "removed";
export type PublishMode = "dry_run" | "github";

export interface SkillBrief {
  id: string;
  name: string;
  category: string;
}

export interface Skill {
  id: string;
  name: string;
  category: SkillCategory;
  proficiency: number;
  aliases: string[];
}

export interface SkillPayload {
  name: string;
  category: SkillCategory;
  proficiency: number;
  aliases: string[];
}

export interface AchievementWordingRequest {
  action_text: string;
  metric_value?: string | null;
  impact_summary?: string | null;
}

export interface AchievementWordingResponse {
  suggestion: string;
  model: string;
}

export type LanguageLevel = "native" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface ProfileLanguage {
  name: string;
  level: LanguageLevel;
}

export interface Profile {
  id: string;
  full_name: string;
  default_headline: string;
  summary: string;
  location: string;
  email: string;
  phone: string;
  links: Record<string, string>;
  languages: ProfileLanguage[];
  updated_at: string;
}

export interface ProfileUpdate {
  full_name: string;
  default_headline: string;
  summary: string;
  location: string;
  email: string;
  phone: string;
  links: Record<string, string>;
  languages: ProfileLanguage[];
}

export interface Achievement {
  id: string;
  parent_type: "experience" | "project";
  parent_id: string;
  action_text: string;
  metric_value: string | null;
  impact_summary: string | null;
  priority_weight: number;
  achieved_on: string | null;
  skills: SkillBrief[];
}

export interface AchievementPayload {
  action_text: string;
  metric_value?: string | null;
  impact_summary?: string | null;
  priority_weight?: number;
  achieved_on?: string | null;
  skill_ids?: string[];
  skill_names?: string[];
}

export interface Experience {
  id: string;
  profile_id: string;
  company: string;
  role_title: string;
  employment_type: string;
  location: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  short_context: string;
  achievements: Achievement[];
}

export interface ExperiencePayload {
  company: string;
  role_title: string;
  employment_type: string;
  location: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  short_context: string;
}

export interface Project {
  id: string;
  profile_id: string;
  name: string;
  tagline: string;
  description: string;
  repo_url: string;
  demo_url: string | null;
  status: ProjectStatus;
  is_featured_github: boolean;
  skills: SkillBrief[];
  achievements: Achievement[];
}

export interface ProjectPayload {
  name: string;
  tagline: string;
  description: string;
  repo_url: string;
  demo_url: string | null;
  status: ProjectStatus;
  is_featured_github: boolean;
  skill_ids?: string[];
  skill_names?: string[];
}

export interface Education {
  id: string;
  profile_id: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  thesis_title: string | null;
  honors: string | null;
}

export interface EducationPayload {
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  thesis_title: string | null;
  honors: string | null;
}

export interface Certification {
  id: string;
  profile_id: string;
  name: string;
  issuer: string;
  issue_date: string;
  expiry_date: string | null;
  credential_id: string | null;
  credential_url: string | null;
  status: CertificationStatus;
  cost: CertificationCost | null;
  skills: SkillBrief[];
}

export interface CertificationPayload {
  name: string;
  issuer: string;
  issue_date: string;
  expiry_date: string | null;
  credential_id: string | null;
  credential_url: string | null;
  status: CertificationStatus;
  cost: CertificationCost | null;
  skill_ids?: string[];
  skill_names?: string[];
}

export interface ViewSelection {
  id: string;
  view_id: string;
  item_type: ViewItemType;
  item_id: string;
  sort_order: number;
  is_visible: boolean;
}

export interface ViewSelectionInput {
  item_type: ViewItemType;
  item_id: string;
  sort_order: number;
  is_visible: boolean;
}

export interface TargetView {
  id: string;
  slug: string;
  display_name: string;
  custom_headline: string | null;
  custom_summary: string | null;
  cv_template: string;
  is_default: boolean;
  selections: ViewSelection[];
}

export interface TargetViewCreatePayload {
  slug: string;
  display_name: string;
  custom_headline?: string | null;
  custom_summary?: string | null;
  cv_template?: string;
  is_default?: boolean;
  clone_from_view_id?: string | null;
}

export interface TargetViewUpdatePayload {
  slug: string;
  display_name: string;
  custom_headline?: string | null;
  custom_summary?: string | null;
  cv_template?: string;
  is_default?: boolean;
}

export interface ContractAchievementV1 {
  id: string;
  action_text: string;
  metric_value: string | null;
  impact_summary: string | null;
  priority_weight: number;
  achieved_on?: string;
  skills: string[];
}

export interface ContractExperienceV1 {
  id: string;
  company: string;
  role_title: string;
  employment_type: string;
  location: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  short_context: string;
  achievements: ContractAchievementV1[];
}

export interface ContractProjectV1 {
  id: string;
  name: string;
  tagline: string;
  description: string;
  repo_url: string;
  demo_url: string | null;
  status: ProjectStatus;
  is_featured_github: boolean;
  skills: string[];
  achievements: ContractAchievementV1[];
}

export interface ContractEducationV1 {
  id: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  thesis_title: string | null;
  honors: string | null;
}

export interface ContractCertificationV1 {
  id: string;
  name: string;
  issuer: string;
  issue_date: string;
  expiry_date: string | null;
  credential_id: string | null;
  credential_url: string | null;
  status: CertificationStatus;
  cost?: CertificationCost;
  skills: string[];
}

export interface ContractSkillCatalogV1 {
  id: string;
  name: string;
  category: SkillCategory;
  proficiency: number;
  aliases: string[];
}

export interface ContractViewIncludeByTypeV1 {
  experiences: string[];
  achievements: string[];
  projects: string[];
  education: string[];
  certifications: string[];
  skills: string[];
}

export interface ContractTargetViewV1 {
  id: string;
  slug: string;
  display_name: string;
  custom_headline: string | null;
  custom_summary: string | null;
  cv_template: string;
  is_default: boolean;
  include_ids: string[];
  include_ids_by_type: ContractViewIncludeByTypeV1;
}

export interface ProfileContractV1 {
  schema_version: "1.0.0";
  generated_at: string;
  identity: {
    id: string;
    full_name: string;
    default_headline: string;
    summary: string;
    location: string;
    email: string;
    phone: string;
    links: Record<string, string>;
    languages?: ProfileLanguage[];
  };
  experiences: ContractExperienceV1[];
  projects: ContractProjectV1[];
  education: ContractEducationV1[];
  certifications: ContractCertificationV1[];
  skills_catalog: ContractSkillCatalogV1[];
  views: Record<string, ContractTargetViewV1>;
}

export interface QualityWarning {
  code: string;
  severity: "warning" | "error";
  section: string;
  item_id: string | null;
  message: string;
}

export interface SyncPreviewResponse {
  contract: ProfileContractV1;
  payload_json: string;
  payload_hash: string;
  warnings: QualityWarning[];
  github_configured: boolean;
  orchestrator_repo: string | null;
  orchestrator_branch: string;
}

export interface DiffItem {
  section: string;
  item_id: string;
  label: string;
  change_type: ChangeType;
  details: string[];
}

export interface LinkedInBlock {
  section_key: string;
  title: string;
  change_type: ChangeType;
  copy_text: string;
}

export interface DiffResult {
  has_changes: boolean;
  is_initial_publish: boolean;
  current_hash: string;
  last_published_hash: string | null;
  last_published_at: string | null;
  changed_sections: string[];
  items: DiffItem[];
  linkedin_blocks: LinkedInBlock[];
  linkedin_sync_md: string;
}

export interface SnapshotSummary {
  id: string;
  schema_version: string;
  payload_hash: string;
  github_commit_sha: string | null;
  mode: PublishMode;
  published_at: string;
}

export interface SnapshotDetail extends SnapshotSummary {
  payload_json: string;
  diff_summary_md: string;
}

export interface PublishRequest {
  mode: PublishMode;
  commit_message?: string;
  force?: boolean;
}

export interface PublishResponse {
  snapshot: SnapshotSummary;
  mode: PublishMode;
  github_commit_sha: string | null;
  exported_files: string[];
  diff: DiffResult;
}

export type ImportSectionId =
  | "profile"
  | "experiences"
  | "education"
  | "certifications"
  | "skills";

export interface ImportFile {
  name: string;
  content_base64: string;
}

export interface ImportNewItem {
  key: string;
  label: string;
  fields: Record<string, string>;
  importable: boolean;
  reason: string | null;
}

export interface ImportDifference {
  field: string;
  linkedin: string;
  careerhub: string;
}

export interface ImportMatchedItem {
  label: string;
  differences: ImportDifference[];
}

export interface ImportSection {
  provided: boolean;
  new: ImportNewItem[];
  matched: ImportMatchedItem[];
  missing: { label: string }[];
}

export interface ImportPreviewResponse {
  sections: Record<ImportSectionId, ImportSection>;
}

export interface ImportApplyResponse {
  created: string[];
  skipped: { key: string; reason: string }[];
}
