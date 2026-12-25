import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  CheckCircle2,
  ExternalLink,
  FileText,
  Languages,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  User,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  Achievement,
  Certification,
  CertificationCost,
  CertificationStatus,
  Education,
  Experience,
  LanguageLevel,
  ProfileLanguage,
  Project,
  ProjectStatus,
  Skill,
  SkillBrief,
  SkillCategory,
} from "../api/types";
import { Badge } from "../components/Badge";
import { ConfirmDialog, type Confirmation } from "../components/ConfirmDialog";
import { DateField } from "../components/DateField";
import { Drawer } from "../components/Drawer";
import { getLinkIcon, getSkillCategoryIcon } from "../components/icons";
import { LoadError } from "../components/LoadError";
import { SkillTagInput } from "../components/SkillTagInput";
import { Toast, type ToastMessage } from "../components/Toast";
import {
  ACHIEVEMENT_DATE_ERROR,
  currentMonth,
  isValidAchievementDate,
  LOG_ACHIEVEMENT_DISABLED_HINT,
  pickCurrentExperience,
} from "../content/achievement-dates";
import { cleanLanguages, LANGUAGE_LEVELS, languageText } from "../content/languages";
import { isValidPeriodDate } from "../content/period-dates";
import {
  isValidLinkUrl,
  LINK_URL_ERROR,
  LINKS_INVALID_TOAST,
  MAIN_LINK_FIELDS,
  MAIN_LINKS_HINT,
  MORE_LINK_FIELDS,
  MORE_LINKS_HINT,
  MORE_LINKS_SUMMARY,
  profileLinkLabel,
  type ProfileLinkField,
} from "../content/profile-links";
import { AchievementWordingSuggest } from "../components/AchievementWordingSuggest";
import { SKILL_CATEGORIES, skillCategoryLabel } from "../content/skill-categories";
import { PROFILE_SECTIONS, type ProfileSection, routeHash } from "../content/routes";
import { CERT_COST_OPTIONS, certificationCostLabel } from "../content/certification-cost";
import { isCertification, OTHER_CREDENTIALS_LABEL } from "../content/credential-kind";

type DrawerMode =
  | null
  | { kind: "bio" }
  | { kind: "experience"; item?: Experience }
  | { kind: "achievement"; parentType: "experience" | "project"; parentId: string; item?: Achievement }
  | { kind: "project"; item?: Project }
  | { kind: "education"; item?: Education }
  | { kind: "certification"; item?: Certification }
  | { kind: "skill"; item?: Skill };

const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: "active", label: "Activo" },
  { value: "completed", label: "Completado" },
  { value: "archived", label: "Archivado" },
];

const CERT_STATUSES: { value: CertificationStatus; label: string }[] = [
  { value: "active", label: "Vigente" },
  { value: "in_progress", label: "En progreso" },
  { value: "expired", label: "Expirada" },
];

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return "Error inesperado al comunicarse con la API.";
}

function describeLoss(name: string, achievements = 0): string {
  const also =
    achievements === 0
      ? ""
      : achievements === 1
        ? " También se borrará su logro."
        : ` También se borrarán sus ${achievements} logros.`;
  return `Se borrará "${name}" y se quitará de tus vistas de CV.${also}`;
}

function ProficiencyDots({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Nivel ${level} de 5`}>
      {[1, 2, 3, 4, 5].map((dot) => (
        <span
          key={dot}
          className={`h-1.5 w-1.5 rounded-full ${
            dot <= level ? "bg-[var(--ink)]" : "bg-[var(--line)]"
          }`}
        />
      ))}
    </span>
  );
}

interface ItemHeaderProps {
  title: string;
  subtitle: string;
  dates?: string;
  badges?: ReactNode;
  onEdit: () => void;
}

function ItemHeader({ title, subtitle, dates, badges, onEdit }: ItemHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="break-words text-lg font-semibold leading-snug">{title}</h3>
          {badges}
        </div>
        <p className="break-words text-sm text-[var(--muted)]">{subtitle}</p>
        {dates && <p className="font-mono text-xs text-[var(--muted)]">{dates}</p>}
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Editar ${title}`}
        className="std-btn-secondary !min-h-[var(--target-min)] shrink-0"
      >
        <Pencil className="h-3 w-3" aria-hidden="true" />
        Editar
      </button>
    </div>
  );
}

function SkillPills({ skills }: { skills: SkillBrief[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {skills.map((s) => {
        const CatIcon = getSkillCategoryIcon(s.category);
        return (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 rounded-[var(--radius-full)] border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]"
          >
            <CatIcon className="h-3 w-3 opacity-75" aria-hidden="true" />
            {s.name}
          </span>
        );
      })}
    </div>
  );
}

export function ProfileEditor({ section }: { section: ProfileSection }) {
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const [skillFilterCat, setSkillFilterCat] = useState<string>("all");

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: api.getProfile });
  const experiencesQuery = useQuery({ queryKey: ["experiences"], queryFn: api.listExperiences });
  const projectsQuery = useQuery({ queryKey: ["projects"], queryFn: api.listProjects });
  const educationQuery = useQuery({ queryKey: ["education"], queryFn: api.listEducation });
  const certificationsQuery = useQuery({
    queryKey: ["certifications"],
    queryFn: api.listCertifications,
  });
  const skillsQuery = useQuery({ queryKey: ["skills"], queryFn: api.listSkills });

  const profile = profileQuery.data;
  const experiences = experiencesQuery.data ?? [];
  const projects = projectsQuery.data ?? [];
  const education = educationQuery.data ?? [];
  const certifications = certificationsQuery.data ?? [];
  const credentialGroups = [
    { heading: null, items: certifications.filter((c) => isCertification(c.name)) },
    {
      heading: OTHER_CREDENTIALS_LABEL,
      items: certifications.filter((c) => !isCertification(c.name)),
    },
  ].filter((group) => group.items.length > 0);
  const skillsCatalog = skillsQuery.data ?? [];

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["profile"] });
    void queryClient.invalidateQueries({ queryKey: ["experiences"] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
    void queryClient.invalidateQueries({ queryKey: ["education"] });
    void queryClient.invalidateQueries({ queryKey: ["certifications"] });
    void queryClient.invalidateQueries({ queryKey: ["skills"] });
    void queryClient.invalidateQueries({ queryKey: ["views"] });
    void queryClient.invalidateQueries({ queryKey: ["sync-preview"] });
    void queryClient.invalidateQueries({ queryKey: ["sync-diff"] });
  };

  // Shared Drawer form states
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [location, setLocation] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});
  const [languages, setLanguages] = useState<ProfileLanguage[]>([]);
  const [showMoreLinks, setShowMoreLinks] = useState(false);
  const [invalidLinks, setInvalidLinks] = useState<string[]>([]);

  const [expCompany, setExpCompany] = useState("");
  const [expRole, setExpRole] = useState("");
  const [expType, setExpType] = useState("full_time");
  const [expLocation, setExpLocation] = useState("");
  const [expStart, setExpStart] = useState("");
  const [expEnd, setExpEnd] = useState("");
  const [expCurrent, setExpCurrent] = useState(false);
  const [expContext, setExpContext] = useState("");

  const [achAction, setAchAction] = useState("");
  const [achMetric, setAchMetric] = useState("");
  const [achImpact, setAchImpact] = useState("");
  const [achDate, setAchDate] = useState("");
  const [achSkills, setAchSkills] = useState<string[]>([]);

  const [projName, setProjName] = useState("");
  const [projTagline, setProjTagline] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projRepo, setProjRepo] = useState("");
  const [projDemo, setProjDemo] = useState("");
  const [projStatus, setProjStatus] = useState<ProjectStatus>("active");
  const [projFeatured, setProjFeatured] = useState(false);
  const [projSkills, setProjSkills] = useState<string[]>([]);

  const [eduInst, setEduInst] = useState("");
  const [eduDegree, setEduDegree] = useState("");
  const [eduField, setEduField] = useState("");
  const [eduStart, setEduStart] = useState("");
  const [eduEnd, setEduEnd] = useState("");
  const [eduThesis, setEduThesis] = useState("");
  const [eduHonors, setEduHonors] = useState("");

  const [certName, setCertName] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certIssueDate, setCertIssueDate] = useState("");
  const [certExpiryDate, setCertExpiryDate] = useState("");
  const [certCredId, setCertCredId] = useState("");
  const [certCredUrl, setCertCredUrl] = useState("");
  const [certStatus, setCertStatus] = useState<CertificationStatus>("active");
  const [certCost, setCertCost] = useState<CertificationCost | "">("");
  const [certSkills, setCertSkills] = useState<string[]>([]);

  const [skillName, setSkillName] = useState("");
  const [skillCategory, setSkillCategory] = useState<SkillCategory>("data");
  const [skillProf, setSkillProf] = useState(4);
  const [skillAliases, setSkillAliases] = useState("");

  // Drawer openers
  const openBioDrawer = () => {
    setFullName(profile?.full_name ?? "");
    setHeadline(profile?.default_headline ?? "");
    setSummary(profile?.summary ?? "");
    setLocation(profile?.location ?? "");
    setEmail(profile?.email ?? "");
    setPhone(profile?.phone ?? "");
    setLinks({ ...(profile?.links ?? {}) });
    setLanguages(profile?.languages ?? []);
    setInvalidLinks([]);
    setShowMoreLinks(MORE_LINK_FIELDS.some((field) => profile?.links[field.key]));
    setDrawer({ kind: "bio" });
  };

  const openExpDrawer = (item?: Experience) => {
    setExpCompany(item?.company ?? "");
    setExpRole(item?.role_title ?? "");
    setExpType(item?.employment_type ?? "full_time");
    setExpLocation(item?.location ?? "");
    setExpStart(item?.start_date ?? "");
    setExpEnd(item?.end_date ?? "");
    setExpCurrent(item?.is_current ?? false);
    setExpContext(item?.short_context ?? "");
    setDrawer({ kind: "experience", item });
  };

  const openAchDrawer = (
    parentType: "experience" | "project",
    parentId: string,
    item?: Achievement,
    prefillDate?: string,
  ) => {
    setAchAction(item?.action_text ?? "");
    setAchMetric(item?.metric_value ?? "");
    setAchImpact(item?.impact_summary ?? "");
    setAchDate(item?.achieved_on ?? prefillDate ?? "");
    setAchSkills(item ? item.skills.map((s) => s.name) : []);
    setDrawer({ kind: "achievement", parentType, parentId, item });
  };

  const openProjDrawer = (item?: Project) => {
    setProjName(item?.name ?? "");
    setProjTagline(item?.tagline ?? "");
    setProjDesc(item?.description ?? "");
    setProjRepo(item?.repo_url ?? "");
    setProjDemo(item?.demo_url ?? "");
    setProjStatus(item?.status ?? "active");
    setProjFeatured(item?.is_featured_github ?? false);
    setProjSkills(item ? item.skills.map((s) => s.name) : []);
    setDrawer({ kind: "project", item });
  };

  const openEduDrawer = (item?: Education) => {
    setEduInst(item?.institution ?? "");
    setEduDegree(item?.degree ?? "");
    setEduField(item?.field_of_study ?? "");
    setEduStart(item?.start_date ?? "");
    setEduEnd(item?.end_date ?? "");
    setEduThesis(item?.thesis_title ?? "");
    setEduHonors(item?.honors ?? "");
    setDrawer({ kind: "education", item });
  };

  const openCertDrawer = (item?: Certification) => {
    setCertName(item?.name ?? "");
    setCertIssuer(item?.issuer ?? "");
    setCertIssueDate(item?.issue_date ?? "");
    setCertExpiryDate(item?.expiry_date ?? "");
    setCertCredId(item?.credential_id ?? "");
    setCertCredUrl(item?.credential_url ?? "");
    setCertStatus(item?.status ?? "active");
    setCertCost(item?.cost ?? "");
    setCertSkills(item ? item.skills.map((s) => s.name) : []);
    setDrawer({ kind: "certification", item });
  };

  const openSkillDrawer = (item?: Skill) => {
    setSkillName(item?.name ?? "");
    setSkillCategory(item?.category ?? "data");
    setSkillProf(item?.proficiency ?? 4);
    setSkillAliases(item ? item.aliases.join(", ") : "");
    setDrawer({ kind: "skill", item });
  };

  // Mutations
  const saveBioMutation = useMutation({
    mutationFn: () =>
      api.updateProfile({
        full_name: fullName,
        default_headline: headline,
        summary,
        location,
        email,
        phone,
        links: Object.fromEntries(
          Object.entries(links)
            .map(([key, url]) => [key, url.trim()])
            .filter(([, url]) => url),
        ),
        languages: cleanLanguages(languages),
      }),
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Perfil actualizado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveExpMutation = useMutation({
    mutationFn: () => {
      const payload = {
        company: expCompany,
        role_title: expRole,
        employment_type: expType,
        location: expLocation,
        start_date: expStart,
        end_date: expCurrent ? null : expEnd || null,
        is_current: expCurrent,
        short_context: expContext,
      };
      if (drawer?.kind === "experience" && drawer.item) {
        return api.updateExperience(drawer.item.id, payload);
      }
      return api.createExperience(payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Cargo guardado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteExpMutation = useMutation({
    mutationFn: api.deleteExperience,
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Cargo eliminado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveAchMutation = useMutation({
    mutationFn: () => {
      if (drawer?.kind !== "achievement") throw new Error("Estado inválido");
      const payload = {
        action_text: achAction,
        metric_value: achMetric || null,
        impact_summary: achImpact || null,
        achieved_on: achDate.trim() || null,
        priority_weight: drawer.item?.priority_weight ?? 10,
        skill_names: achSkills,
      };
      if (drawer.parentType === "experience") {
        return drawer.item
          ? api.updateExperienceAchievement(drawer.parentId, drawer.item.id, payload)
          : api.createExperienceAchievement(drawer.parentId, payload);
      }
      return drawer.item
        ? api.updateProjectAchievement(drawer.parentId, drawer.item.id, payload)
        : api.createProjectAchievement(drawer.parentId, payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Logro guardado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteAchMutation = useMutation({
    mutationFn: (args: { parentType: "experience" | "project"; parentId: string; achId: string }) =>
      args.parentType === "experience"
        ? api.deleteExperienceAchievement(args.parentId, args.achId)
        : api.deleteProjectAchievement(args.parentId, args.achId),
    onSuccess: () => {
      invalidateAll();
      setToast({ tone: "success", text: "Logro eliminado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const reorderAchMutation = useMutation({
    mutationFn: (args: { parentType: "experience" | "project"; parentId: string; ids: string[] }) =>
      args.parentType === "experience"
        ? api.reorderExperienceAchievements(args.parentId, args.ids)
        : api.reorderProjectAchievements(args.parentId, args.ids),
    onSuccess: () => invalidateAll(),
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveProjMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: projName,
        tagline: projTagline,
        description: projDesc,
        repo_url: projRepo,
        demo_url: projDemo || null,
        status: projStatus,
        is_featured_github: projFeatured,
        skill_names: projSkills,
      };
      if (drawer?.kind === "project" && drawer.item) {
        return api.updateProject(drawer.item.id, payload);
      }
      return api.createProject(payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Proyecto guardado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteProjMutation = useMutation({
    mutationFn: api.deleteProject,
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Proyecto eliminado." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveEduMutation = useMutation({
    mutationFn: () => {
      const payload = {
        institution: eduInst,
        degree: eduDegree,
        field_of_study: eduField,
        start_date: eduStart,
        end_date: eduEnd || null,
        thesis_title: eduThesis || null,
        honors: eduHonors || null,
      };
      if (drawer?.kind === "education" && drawer.item) {
        return api.updateEducation(drawer.item.id, payload);
      }
      return api.createEducation(payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Educación guardada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteEduMutation = useMutation({
    mutationFn: api.deleteEducation,
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Educación eliminada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveCertMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: certName,
        issuer: certIssuer,
        issue_date: certIssueDate,
        expiry_date: certExpiryDate || null,
        credential_id: certCredId || null,
        credential_url: certCredUrl || null,
        status: certStatus,
        cost: certCost || null,
        skill_names: certSkills,
      };
      if (drawer?.kind === "certification" && drawer.item) {
        return api.updateCertification(drawer.item.id, payload);
      }
      return api.createCertification(payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Certificación guardada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteCertMutation = useMutation({
    mutationFn: api.deleteCertification,
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Certificación eliminada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveSkillMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: skillName,
        category: skillCategory,
        proficiency: skillProf,
        aliases: skillAliases
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (drawer?.kind === "skill" && drawer.item) {
        return api.updateSkill(drawer.item.id, payload);
      }
      return api.createSkill(payload);
    },
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Skill guardada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteSkillMutation = useMutation({
    mutationFn: api.deleteSkill,
    onSuccess: () => {
      setDrawer(null);
      invalidateAll();
      setToast({ tone: "success", text: "Skill eliminada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const moveAchievement = (
    parentType: "experience" | "project",
    parentId: string,
    list: Achievement[],
    index: number,
    delta: -1 | 1,
  ) => {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((a) => a.id);
    const cur = ids[index];
    const swap = ids[target];
    if (!cur || !swap) return;
    ids[index] = swap;
    ids[target] = cur;
    reorderAchMutation.mutate({ parentType, parentId, ids });
  };

  const confirmDelete = (what: string, message: string, onConfirm: () => void) =>
    setConfirmation({
      title: `¿Eliminar ${what}?`,
      message: `${message} No se puede deshacer.`,
      confirmLabel: "Eliminar",
      onConfirm,
    });

  const totalAchievements =
    experiences.reduce((sum, e) => sum + e.achievements.length, 0) +
    projects.reduce((sum, p) => sum + p.achievements.length, 0);

  const currentExperience = pickCurrentExperience(experiences);
  const achDateValid = isValidAchievementDate(achDate);

  const primaryActions: Record<ProfileSection, { label: string; run: () => void }> = {
    bio: { label: "Editar datos", run: openBioDrawer },
    experiences: { label: "Agregar cargo", run: () => openExpDrawer() },
    projects: { label: "Agregar proyecto", run: () => openProjDrawer() },
    education: { label: "Agregar educación", run: () => openEduDrawer() },
    certifications: { label: "Agregar certificación", run: () => openCertDrawer() },
    skills: { label: "Agregar skill", run: () => openSkillDrawer() },
  };
  const primaryAction = primaryActions[section];

  const counts: Record<ProfileSection, number | null> = {
    bio: null,
    experiences: experiences.length,
    projects: projects.length,
    education: education.length,
    certifications: certifications.length,
    skills: skillsCatalog.length,
  };

  const filteredSkills =
    skillFilterCat === "all"
      ? skillsCatalog
      : skillsCatalog.filter((s) => s.category === skillFilterCat);

  const saveBio = () => {
    const invalid = [...MAIN_LINK_FIELDS, ...MORE_LINK_FIELDS]
      .map((field) => field.key)
      .filter((key) => (links[key] ?? "").trim() && !isValidLinkUrl(links[key] ?? ""));
    setInvalidLinks(invalid);
    if (invalid.length === 0) {
      saveBioMutation.mutate();
      return;
    }
    if (MORE_LINK_FIELDS.some((field) => invalid.includes(field.key))) setShowMoreLinks(true);
    setToast({ tone: "error", text: LINKS_INVALID_TOAST });
    requestAnimationFrame(() => document.getElementById(`profile-link-${invalid[0]}`)?.focus());
  };

  const renderLinkField = (field: ProfileLinkField) => {
    const invalid = invalidLinks.includes(field.key);
    return (
      <div key={field.key}>
        <label
          htmlFor={`profile-link-${field.key}`}
          className="mb-1 block text-xs font-medium text-[var(--muted)]"
        >
          {field.label}
        </label>
        <input
          id={`profile-link-${field.key}`}
          type="url"
          value={links[field.key] ?? ""}
          onChange={(e) => {
            setLinks((prev) => ({ ...prev, [field.key]: e.target.value }));
            setInvalidLinks((prev) => prev.filter((key) => key !== field.key));
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `profile-link-${field.key}-error` : undefined}
          className={`std-input${invalid ? " border-[var(--bad)]" : ""}`}
        />
        {invalid && (
          <p id={`profile-link-${field.key}-error`} className="mt-1 text-xs text-[var(--bad)]">
            {LINK_URL_ERROR}
          </p>
        )}
      </div>
    );
  };

  const renderAchievementRows = (
    parentType: "experience" | "project",
    parentId: string,
    list: Achievement[],
  ) => (
    <div className="space-y-2">
      {list.length === 0 && <p className="text-sm text-[var(--muted)]">Sin logros aún.</p>}
      {list.map((ach, idx) => {
        const menuOpen = menuId === ach.id;
        return (
          <div key={ach.id} className="std-card-subtle space-y-2 px-4 pb-1 pt-3">
            <p className="break-words text-sm leading-relaxed">{ach.action_text}</p>
            {(ach.metric_value || ach.achieved_on) && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {ach.metric_value && (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <TrendingUp className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                    {ach.metric_value}
                  </span>
                )}
                {ach.achieved_on && (
                  <span className="font-mono text-[var(--muted)]">{ach.achieved_on}</span>
                )}
              </p>
            )}
            {ach.skills.length > 0 && <SkillPills skills={ach.skills} />}
            <div className="-mr-2 flex flex-wrap items-center justify-end">
              {menuOpen && (
                <>
                  <button
                    type="button"
                    disabled={idx === 0 || reorderAchMutation.isPending}
                    onClick={() => moveAchievement(parentType, parentId, list, idx, -1)}
                    className="std-btn-quiet"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Subir
                  </button>
                  <button
                    type="button"
                    disabled={idx === list.length - 1 || reorderAchMutation.isPending}
                    onClick={() => moveAchievement(parentType, parentId, list, idx, 1)}
                    className="std-btn-quiet"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    Bajar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      confirmDelete("este logro", `Se borrará "${ach.action_text}".`, () =>
                        deleteAchMutation.mutate({ parentType, parentId, achId: ach.id }),
                      )
                    }
                    className="std-btn-quiet !text-[var(--bad)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Eliminar
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => openAchDrawer(parentType, parentId, ach)}
                className="std-btn-quiet"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Editar
              </button>
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-label="Más acciones del logro"
                onClick={() => setMenuId(menuOpen ? null : ach.id)}
                className="std-btn-quiet min-w-[var(--target-min)]"
              >
                <Ellipsis className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => openAchDrawer(parentType, parentId)}
        className="std-btn-quiet"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        Agregar logro
      </button>
    </div>
  );

  // Another section, by a link or the Back button, leaves the open form behind.
  useEffect(() => {
    setDrawer(null);
    setMenuId(null);
  }, [section]);

  const loaded = [
    profileQuery,
    experiencesQuery,
    projectsQuery,
    educationQuery,
    certificationsQuery,
    skillsQuery,
  ].every((q) => q.data);
  useEffect(() => {
    tabsRef.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [section, loaded]);

  const loads = [
    profileQuery,
    experiencesQuery,
    projectsQuery,
    educationQuery,
    certificationsQuery,
    skillsQuery,
  ];
  if (loads.some((q) => q.isError && !q.data)) {
    return (
      <LoadError
        message="No se pudo cargar tu perfil. Tus datos no se han borrado."
        retrying={loads.some((q) => q.isFetching)}
        onRetry={() => loads.filter((q) => q.isError).forEach((q) => void q.refetch())}
      />
    );
  }
  if (loads.some((q) => q.isPending)) {
    return (
      <div role="status" className="std-card p-10 text-center text-sm text-[var(--muted)]">
        Cargando tu perfil...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast message={toast} onDismiss={() => setToast(null)} />

      <header className="space-y-1">
        <h1 className="break-words text-[length:var(--text-xl)] font-bold leading-tight">
          {profile?.full_name || "Tu perfil"}
        </h1>
        <p className="text-sm text-[var(--muted)]">
          {experiences.length === 1 ? "1 cargo" : `${experiences.length} cargos`} y{" "}
          {totalAchievements === 1 ? "1 logro" : `${totalAchievements} logros`}
        </p>
      </header>

      <nav
        ref={tabsRef}
        aria-label="Secciones del perfil"
        className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {PROFILE_SECTIONS.map(({ id, label }) => {
          const active = section === id;
          return (
            <a
              key={id}
              href={routeHash({ screen: "editor", section: id })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-[var(--target-min)] shrink-0 items-center gap-1.5 rounded-[var(--radius-full)] px-4 text-sm font-semibold transition-colors ${
                active
                  ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
              {counts[id] !== null && <span className="tabular-nums">{counts[id]}</span>}
            </a>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[length:var(--text-l)] font-bold">
          {PROFILE_SECTIONS.find((s) => s.id === section)?.label}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {section === "experiences" && (
            <button
              type="button"
              disabled={!currentExperience}
              aria-describedby={currentExperience ? undefined : "pe-log-achievement-hint"}
              onClick={() =>
                currentExperience &&
                openAchDrawer("experience", currentExperience.id, undefined, currentMonth())
              }
              className="std-btn-secondary !min-h-[var(--target-min)]"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Registrar logro
            </button>
          )}
          <button type="button" onClick={primaryAction.run} className="std-btn-primary">
            {section === "bio" ? (
              <Pencil className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            {primaryAction.label}
          </button>
        </div>
        {section === "experiences" && !currentExperience && (
          <p id="pe-log-achievement-hint" className="w-full text-xs text-[var(--muted)]">
            {LOG_ACHIEVEMENT_DISABLED_HINT}
          </p>
        )}
      </div>

      {counts[section] === 0 && (
        <p className="std-card p-6 text-sm text-[var(--muted)]">
          Aún no hay nada en esta sección. Usa el botón {primaryAction.label} para empezar.
        </p>
      )}

      {section === "bio" && (
        <section className="border-t border-[var(--line)] pt-6">
          <dl className="vibe-details">
            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <User className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Identidad
            </dt>
            <dd className="text-base font-semibold">{profile?.full_name || "Sin nombre"}</dd>

            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <MapPin className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Ubicación
            </dt>
            <dd className="text-[var(--muted)]">{profile?.location || "—"}</dd>

            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <Sparkles className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Titular
            </dt>
            <dd className="leading-relaxed">{profile?.default_headline || "—"}</dd>

            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <Link2 className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Enlaces
            </dt>
            <dd className="flex flex-wrap gap-2">
              {profile?.email && (
                <span className="std-pill">
                  <Mail className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
                  {profile.email}
                </span>
              )}
              {profile?.phone && (
                <span className="std-pill">
                  <Phone className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
                  {profile.phone}
                </span>
              )}
              {Object.entries(profile?.links ?? {}).map(([key, url]) => {
                const LinkIcon = getLinkIcon(key);
                return (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="std-pill hover:border-[var(--ink)]"
                  >
                    <LinkIcon className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
                    <span>{profileLinkLabel(key)}</span>
                    <ExternalLink className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  </a>
                );
              })}
            </dd>

            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <Languages className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Idiomas
            </dt>
            <dd className="text-[var(--muted)]">
              {profile?.languages?.map(languageText).join(", ") || "—"}
            </dd>

            <dt className="inline-flex items-center gap-1.5 sm:justify-end">
              <FileText className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              Extracto
            </dt>
            <dd className="whitespace-pre-line text-sm leading-relaxed text-[var(--muted)]">
              {profile?.summary || "Sin resumen todavía."}
            </dd>
          </dl>
        </section>
      )}

      {section === "experiences" && experiences.length > 0 && (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {experiences.map((exp) => (
            <article key={exp.id} className="space-y-4 py-6">
              <ItemHeader
                title={exp.role_title}
                subtitle={exp.company}
                dates={`${exp.start_date} a ${exp.is_current ? "hoy" : exp.end_date ?? "sin fecha"}`}
                badges={
                  exp.is_current && (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Actual
                    </Badge>
                  )
                }
                onEdit={() => openExpDrawer(exp)}
              />
              {exp.short_context && (
                <p className="max-w-prose break-words text-sm text-[var(--muted)]">
                  {exp.short_context}
                </p>
              )}
              {renderAchievementRows("experience", exp.id, exp.achievements)}
            </article>
          ))}
        </div>
      )}

      {section === "projects" && projects.length > 0 && (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {projects.map((proj) => (
            <article key={proj.id} className="space-y-4 py-6">
              <ItemHeader
                title={proj.name}
                subtitle={proj.tagline}
                badges={
                  <>
                    <Badge>
                      {PROJECT_STATUSES.find((st) => st.value === proj.status)?.label ?? proj.status}
                    </Badge>
                    {proj.is_featured_github && <Badge tone="info">GitHub</Badge>}
                  </>
                }
                onEdit={() => openProjDrawer(proj)}
              />
              {proj.skills.length > 0 && <SkillPills skills={proj.skills} />}
              {renderAchievementRows("project", proj.id, proj.achievements)}
            </article>
          ))}
        </div>
      )}

      {section === "education" && education.length > 0 && (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {education.map((ed) => (
            <article key={ed.id} className="space-y-3 py-6">
              <ItemHeader
                title={ed.degree}
                subtitle={ed.institution}
                dates={`${ed.start_date} a ${ed.end_date ?? "hoy"}`}
                onEdit={() => openEduDrawer(ed)}
              />
              {ed.honors && (
                <p className="max-w-prose whitespace-pre-line break-words text-sm text-[var(--muted)]">
                  {ed.honors}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {section === "certifications" &&
        credentialGroups.map(({ heading, items }) => (
          <section key={heading} className="space-y-4">
            {heading && <h2 className="text-[length:var(--text-l)] font-bold">{heading}</h2>}
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {items.map((cert) => (
                <article key={cert.id} className="space-y-3 py-6">
                  <ItemHeader
                    title={cert.name}
                    subtitle={
                      cert.credential_id ? `${cert.issuer} · ID ${cert.credential_id}` : cert.issuer
                    }
                    dates={
                      cert.expiry_date ? `${cert.issue_date} a ${cert.expiry_date}` : cert.issue_date
                    }
                    badges={
                      <>
                        <Badge
                          tone={
                            cert.status === "active"
                              ? "success"
                              : cert.status === "in_progress"
                                ? "info"
                                : "warning"
                          }
                        >
                          {CERT_STATUSES.find((st) => st.value === cert.status)?.label ?? cert.status}
                        </Badge>
                        {certificationCostLabel(cert.cost) && (
                          <Badge tone={cert.cost === "paid" ? "info" : "neutral"}>
                            {certificationCostLabel(cert.cost)}
                          </Badge>
                        )}
                      </>
                    }
                    onEdit={() => openCertDrawer(cert)}
                  />
                  {cert.skills.length > 0 && <SkillPills skills={cert.skills} />}
                  {cert.credential_url && (
                    <a
                      href={cert.credential_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[var(--target-min)] items-center gap-1.5 text-sm font-semibold text-[var(--accent)] hover:underline"
                    >
                      Ver credencial
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">de {cert.name} (abre otra pestaña)</span>
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}

      {section === "skills" && skillsCatalog.length > 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={skillFilterCat === "all"}
              onClick={() => setSkillFilterCat("all")}
              className={`inline-flex min-h-[2.1rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3.5 text-xs font-semibold transition-colors ${
                skillFilterCat === "all"
                  ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  : "border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Todas ({skillsCatalog.length})
            </button>
            {SKILL_CATEGORIES.map((cat) => {
              const CatIcon = getSkillCategoryIcon(cat.value);
              return (
                <button
                  key={cat.value}
                  type="button"
                  aria-pressed={skillFilterCat === cat.value}
                  onClick={() => setSkillFilterCat(cat.value)}
                  className={`inline-flex min-h-[2.1rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3.5 text-xs font-semibold transition-colors ${
                    skillFilterCat === cat.value
                      ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                      : "border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSkills.map((skill) => {
              const CatIcon = getSkillCategoryIcon(skill.category);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => openSkillDrawer(skill)}
                  className="std-card flex flex-col items-start gap-2 p-4 text-left transition-transform hover:-translate-y-0.5 hover:border-[var(--ink)]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-[0.45rem] bg-[var(--sand)] text-[var(--ink)]">
                        <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      {skill.name}
                    </span>
                    <ProficiencyDots level={skill.proficiency} />
                  </div>
                  <div className="flex items-center gap-2 pl-9 text-xs text-[var(--muted)]">
                    <span>{skillCategoryLabel(skill.category)}</span>
                    {skill.aliases.length > 0 && (
                      <span className="truncate">· {skill.aliases.slice(0, 2).join(", ")}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SLIDE-OVER DRAWERS */}
      <Drawer
        open={drawer?.kind === "bio"}
        title="Editar identidad y bio"
        draft={JSON.stringify([
          fullName,
          headline,
          summary,
          location,
          email,
          phone,
          links,
          languages,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={saveBioMutation.isPending}
              onClick={saveBio}
              className="std-btn-primary"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="pe-bio-nombre" className="mb-1 block text-xs font-medium text-[var(--muted)]">Nombre</label>
            <input
              id="pe-bio-nombre"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-bio-titular" className="mb-1 block text-xs font-medium text-[var(--muted)]">Titular</label>
            <input
              id="pe-bio-titular"
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-bio-extracto" className="mb-1 block text-xs font-medium text-[var(--muted)]">Extracto</label>
            <textarea
              id="pe-bio-extracto"
              rows={6}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="std-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pe-bio-ubicacion" className="mb-1 block text-xs font-medium text-[var(--muted)]">Ubicación</label>
              <input
                id="pe-bio-ubicacion"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-bio-email" className="mb-1 block text-xs font-medium text-[var(--muted)]">Email</label>
              <input
                id="pe-bio-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-bio-telefono" className="mb-1 block text-xs font-medium text-[var(--muted)]">Teléfono</label>
              <input
                id="pe-bio-telefono"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="std-input"
              />
            </div>
          </div>
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[var(--ink)]">Enlaces</legend>
            <p className="text-xs text-[var(--muted)]">{MAIN_LINKS_HINT}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MAIN_LINK_FIELDS.map(renderLinkField)}
            </div>
            <details
              open={showMoreLinks}
              onToggle={(e) => setShowMoreLinks(e.currentTarget.open)}
              className="space-y-3"
            >
              <summary className="cursor-pointer rounded-[var(--radius-s)] text-xs font-semibold leading-[var(--target-min)] text-[var(--ink)] hover:text-[var(--accent)] active:opacity-75">
                {MORE_LINKS_SUMMARY}
              </summary>
              <p className="text-xs text-[var(--muted)]">{MORE_LINKS_HINT}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MORE_LINK_FIELDS.map(renderLinkField)}
              </div>
            </details>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[var(--ink)]">Idiomas</legend>
            {languages.map((language, index) => {
              const update = (change: Partial<ProfileLanguage>) =>
                setLanguages((rows) =>
                  rows.map((row, i) => (i === index ? { ...row, ...change } : row)),
                );
              return (
                <div key={index} className="flex flex-wrap items-end gap-3">
                  <div className="min-w-32 flex-1">
                    <label htmlFor={`pe-bio-idioma-${index}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Idioma {index + 1}
                    </label>
                    <input
                      id={`pe-bio-idioma-${index}`}
                      type="text"
                      value={language.name}
                      onChange={(e) => update({ name: e.target.value })}
                      className="std-input"
                    />
                  </div>
                  <div className="min-w-32 flex-1">
                    <label htmlFor={`pe-bio-nivel-${index}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Nivel <span className="sr-only">del idioma {index + 1}</span>
                    </label>
                    <select
                      id={`pe-bio-nivel-${index}`}
                      value={language.level}
                      onChange={(e) => update({ level: e.target.value as LanguageLevel })}
                      className="std-input"
                    >
                      {LANGUAGE_LEVELS.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${language.name || `idioma ${index + 1}`}`}
                    onClick={() => setLanguages((rows) => rows.filter((_, i) => i !== index))}
                    className="std-btn-secondary !min-h-[var(--target-min)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setLanguages((rows) => [...rows, { name: "", level: "B1" }])}
              className="std-btn-secondary !min-h-[var(--target-min)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Agregar idioma
            </button>
          </fieldset>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "experience"}
        title={drawer?.kind === "experience" && drawer.item ? "Editar cargo" : "Nuevo cargo"}
        draft={JSON.stringify([
          expCompany,
          expRole,
          expType,
          expLocation,
          expStart,
          expEnd,
          expCurrent,
          expContext,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            {drawer?.kind === "experience" && drawer.item && (
              <button
                type="button"
                onClick={() =>
                  confirmDelete(
                    "este cargo",
                    describeLoss(`${drawer.item!.role_title}, ${drawer.item!.company}`, drawer.item!.achievements.length),
                    () => deleteExpMutation.mutate(drawer.item!.id),
                  )
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                !expCompany.trim() ||
                !expRole.trim() ||
                !expStart.trim() ||
                !isValidPeriodDate(expStart) ||
                (!expCurrent && !isValidPeriodDate(expEnd)) ||
                saveExpMutation.isPending
              }
              onClick={() => saveExpMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pe-experience-empresa" className="mb-1 block text-xs font-medium text-[var(--muted)]">Empresa *</label>
              <input
                id="pe-experience-empresa"
                type="text"
                value={expCompany}
                onChange={(e) => setExpCompany(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-experience-cargo" className="mb-1 block text-xs font-medium text-[var(--muted)]">Cargo *</label>
              <input
                id="pe-experience-cargo"
                type="text"
                value={expRole}
                onChange={(e) => setExpRole(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-experience-contrato" className="mb-1 block text-xs font-medium text-[var(--muted)]">Contrato</label>
              <select
                id="pe-experience-contrato"
                value={expType}
                onChange={(e) => setExpType(e.target.value)}
                className="std-input"
              >
                <option value="full_time">Tiempo completo</option>
                <option value="part_time">Medio tiempo</option>
                <option value="contract">Contrato / Freelance</option>
                <option value="internship">Práctica</option>
              </select>
            </div>
            <div>
              <label htmlFor="pe-experience-ubicacion" className="mb-1 block text-xs font-medium text-[var(--muted)]">Ubicación</label>
              <input
                id="pe-experience-ubicacion"
                type="text"
                value={expLocation}
                onChange={(e) => setExpLocation(e.target.value)}
                className="std-input"
              />
            </div>
            <DateField
              id="pe-experience-inicio"
              label="Inicio (AAAA-MM) *"
              value={expStart}
              onChange={setExpStart}
              placeholder="2024-07"
            />
            <DateField
              id="pe-experience-fin"
              label="Fin (AAAA-MM)"
              value={expCurrent ? "" : expEnd}
              onChange={setExpEnd}
              placeholder="2025-12"
              disabled={expCurrent}
            />
          </div>
          <label className="inline-flex min-h-[2rem] items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={expCurrent}
              onChange={(e) => setExpCurrent(e.target.checked)}
            />
            Cargo actual
          </label>
          <div>
            <label
              htmlFor="pe-experience-contexto-breve"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Contexto breve
            </label>
            <textarea
              id="pe-experience-contexto-breve"
              rows={3}
              value={expContext}
              onChange={(e) => setExpContext(e.target.value)}
              className="std-input"
            />
          </div>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "achievement"}
        title={drawer?.kind === "achievement" && drawer.item ? "Editar logro" : "Nuevo logro"}
        draft={JSON.stringify([
          achAction,
          achMetric,
          achImpact,
          achDate,
          achSkills,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!achAction.trim() || !achDateValid || saveAchMutation.isPending}
              onClick={() => saveAchMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar logro
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="pe-achievement-accion-bullet"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Acción / Bullet *
            </label>
            <textarea
              id="pe-achievement-accion-bullet"
              rows={3}
              value={achAction}
              onChange={(e) => setAchAction(e.target.value)}
              className="std-input"
            />
          </div>
          <AchievementWordingSuggest
            actionText={achAction}
            metricValue={achMetric}
            impactSummary={achImpact}
            onApply={setAchAction}
          />
          <div>
            <label
              htmlFor="pe-achievement-metrica"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Métrica (opcional)
            </label>
            <input
              id="pe-achievement-metrica"
              type="text"
              value={achMetric}
              onChange={(e) => setAchMetric(e.target.value)}
              placeholder="Ej. -80% tiempo de entrega"
              className="std-input"
            />
          </div>
          <div>
            <label
              htmlFor="pe-achievement-impacto-resumido"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Impacto resumido
            </label>
            <input
              id="pe-achievement-impacto-resumido"
              type="text"
              value={achImpact}
              onChange={(e) => setAchImpact(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label
              htmlFor="pe-achievement-fecha"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Fecha del logro (AAAA-MM)
            </label>
            <input
              id="pe-achievement-fecha"
              type="text"
              value={achDate}
              onChange={(e) => setAchDate(e.target.value)}
              placeholder="2026-12"
              aria-invalid={!achDateValid}
              aria-describedby={achDateValid ? undefined : "pe-achievement-fecha-error"}
              className="std-input font-mono"
            />
            {!achDateValid && (
              <p id="pe-achievement-fecha-error" className="mt-1 text-xs text-[var(--bad)]">
                {ACHIEVEMENT_DATE_ERROR}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="pe-achievement-skills-asociadas"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Skills asociadas
            </label>
            <SkillTagInput
              id="pe-achievement-skills-asociadas"
              catalog={skillsCatalog}
              selectedNames={achSkills}
              onChange={setAchSkills}
            />
          </div>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "project"}
        title={drawer?.kind === "project" && drawer.item ? "Editar proyecto" : "Nuevo proyecto"}
        draft={JSON.stringify([
          projName,
          projTagline,
          projDesc,
          projRepo,
          projDemo,
          projStatus,
          projFeatured,
          projSkills,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            {drawer?.kind === "project" && drawer.item && (
              <button
                type="button"
                onClick={() =>
                  confirmDelete(
                    "este proyecto",
                    describeLoss(drawer.item!.name, drawer.item!.achievements.length),
                    () => deleteProjMutation.mutate(drawer.item!.id),
                  )
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!projName.trim() || saveProjMutation.isPending}
              onClick={() => saveProjMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pe-project-nombre" className="mb-1 block text-xs font-medium text-[var(--muted)]">Nombre *</label>
              <input
                id="pe-project-nombre"
                type="text"
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-project-estado" className="mb-1 block text-xs font-medium text-[var(--muted)]">Estado</label>
              <select
                id="pe-project-estado"
                value={projStatus}
                onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
                className="std-input"
              >
                {PROJECT_STATUSES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pe-project-tagline" className="mb-1 block text-xs font-medium text-[var(--muted)]">Tagline</label>
            <input
              id="pe-project-tagline"
              type="text"
              value={projTagline}
              onChange={(e) => setProjTagline(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-project-descripcion" className="mb-1 block text-xs font-medium text-[var(--muted)]">Descripción</label>
            <textarea
              id="pe-project-descripcion"
              rows={3}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-project-repo-url" className="mb-1 block text-xs font-medium text-[var(--muted)]">Repo URL</label>
            <input
              id="pe-project-repo-url"
              type="url"
              value={projRepo}
              onChange={(e) => setProjRepo(e.target.value)}
              placeholder="https://github.com/SVN11X/..."
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-project-demo-url" className="mb-1 block text-xs font-medium text-[var(--muted)]">Demo URL</label>
            <input
              id="pe-project-demo-url"
              type="url"
              value={projDemo}
              onChange={(e) => setProjDemo(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-project-skills" className="mb-1 block text-xs font-medium text-[var(--muted)]">Skills</label>
            <SkillTagInput
              id="pe-project-skills"
              catalog={skillsCatalog}
              selectedNames={projSkills}
              onChange={setProjSkills}
            />
          </div>
          <label className="inline-flex min-h-[2rem] items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={projFeatured}
              onChange={(e) => setProjFeatured(e.target.checked)}
            />
            Destacado en GitHub
          </label>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "education"}
        title={drawer?.kind === "education" && drawer.item ? "Editar educación" : "Nueva educación"}
        draft={JSON.stringify([
          eduInst,
          eduDegree,
          eduField,
          eduStart,
          eduEnd,
          eduThesis,
          eduHonors,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            {drawer?.kind === "education" && drawer.item && (
              <button
                type="button"
                onClick={() =>
                  confirmDelete(
                    "esta educación",
                    describeLoss(`${drawer.item!.degree}, ${drawer.item!.institution}`),
                    () => deleteEduMutation.mutate(drawer.item!.id),
                  )
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                !eduInst.trim() ||
                !eduDegree.trim() ||
                !eduField.trim() ||
                !eduStart.trim() ||
                !isValidPeriodDate(eduStart) ||
                !isValidPeriodDate(eduEnd) ||
                saveEduMutation.isPending
              }
              onClick={() => saveEduMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="pe-education-institucion"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Institución *
            </label>
            <input
              id="pe-education-institucion"
              type="text"
              value={eduInst}
              onChange={(e) => setEduInst(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-education-titulo" className="mb-1 block text-xs font-medium text-[var(--muted)]">Título *</label>
            <input
              id="pe-education-titulo"
              type="text"
              value={eduDegree}
              onChange={(e) => setEduDegree(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label
              htmlFor="pe-education-area-de-estudio"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Área de estudio *
            </label>
            <input
              id="pe-education-area-de-estudio"
              type="text"
              value={eduField}
              onChange={(e) => setEduField(e.target.value)}
              className="std-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DateField
              id="pe-education-inicio"
              label="Inicio (AAAA-MM) *"
              value={eduStart}
              onChange={setEduStart}
              placeholder="2018-03"
            />
            <DateField
              id="pe-education-fin"
              label="Fin (AAAA-MM)"
              value={eduEnd}
              onChange={setEduEnd}
              placeholder="2023-12"
            />
          </div>
          <div>
            <label htmlFor="pe-education-tesis" className="mb-1 block text-xs font-medium text-[var(--muted)]">Tesis</label>
            <input
              id="pe-education-tesis"
              type="text"
              value={eduThesis}
              onChange={(e) => setEduThesis(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label
              htmlFor="pe-education-honores-premios"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Honores / Premios
            </label>
            <textarea
              id="pe-education-honores-premios"
              rows={3}
              value={eduHonors}
              onChange={(e) => setEduHonors(e.target.value)}
              className="std-input"
            />
          </div>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "certification"}
        title={
          drawer?.kind === "certification" && drawer.item
            ? "Editar certificación"
            : "Nueva certificación"
        }
        draft={JSON.stringify([
          certName,
          certIssuer,
          certIssueDate,
          certExpiryDate,
          certCredId,
          certCredUrl,
          certStatus,
          certCost,
          certSkills,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            {drawer?.kind === "certification" && drawer.item && (
              <button
                type="button"
                onClick={() =>
                  confirmDelete(
                    "esta certificación",
                    describeLoss(drawer.item!.name),
                    () => deleteCertMutation.mutate(drawer.item!.id),
                  )
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                !certName.trim() ||
                !certIssuer.trim() ||
                !certIssueDate.trim() ||
                !isValidPeriodDate(certIssueDate) ||
                !isValidPeriodDate(certExpiryDate) ||
                saveCertMutation.isPending
              }
              onClick={() => saveCertMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="pe-certification-nombre" className="mb-1 block text-xs font-medium text-[var(--muted)]">Nombre *</label>
            <input
              id="pe-certification-nombre"
              type="text"
              value={certName}
              onChange={(e) => setCertName(e.target.value)}
              className="std-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pe-certification-emisor" className="mb-1 block text-xs font-medium text-[var(--muted)]">Emisor *</label>
              <input
                id="pe-certification-emisor"
                type="text"
                value={certIssuer}
                onChange={(e) => setCertIssuer(e.target.value)}
                className="std-input"
              />
            </div>
            <div>
              <label htmlFor="pe-certification-tipo" className="mb-1 block text-xs font-medium text-[var(--muted)]">Tipo</label>
              <select
                id="pe-certification-tipo"
                value={certCost}
                onChange={(e) => setCertCost(e.target.value as CertificationCost | "")}
                className="std-input"
              >
                {CERT_COST_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pe-certification-estado" className="mb-1 block text-xs font-medium text-[var(--muted)]">Estado</label>
              <select
                id="pe-certification-estado"
                value={certStatus}
                onChange={(e) => setCertStatus(e.target.value as CertificationStatus)}
                className="std-input"
              >
                {CERT_STATUSES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
            <DateField
              id="pe-certification-emision"
              label="Emisión (AAAA-MM) *"
              value={certIssueDate}
              onChange={setCertIssueDate}
              placeholder="2025-12"
            />
            <DateField
              id="pe-certification-expiracion"
              label="Expiración (AAAA-MM)"
              value={certExpiryDate}
              onChange={setCertExpiryDate}
              placeholder="2027-12"
            />
          </div>
          <div>
            <label
              htmlFor="pe-certification-id-credencial"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              ID Credencial
            </label>
            <input
              id="pe-certification-id-credencial"
              type="text"
              value={certCredId}
              onChange={(e) => setCertCredId(e.target.value)}
              className="std-input font-mono"
            />
          </div>
          <div>
            <label
              htmlFor="pe-certification-url-verificacion"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              URL verificación
            </label>
            <input
              id="pe-certification-url-verificacion"
              type="url"
              value={certCredUrl}
              onChange={(e) => setCertCredUrl(e.target.value)}
              className="std-input"
            />
          </div>
          <div>
            <label htmlFor="pe-certification-skills" className="mb-1 block text-xs font-medium text-[var(--muted)]">Skills</label>
            <SkillTagInput
              id="pe-certification-skills"
              catalog={skillsCatalog}
              selectedNames={certSkills}
              onChange={setCertSkills}
            />
          </div>
        </div>
      </Drawer>

      <Drawer
        open={drawer?.kind === "skill"}
        title={drawer?.kind === "skill" && drawer.item ? "Editar skill" : "Nueva skill"}
        draft={JSON.stringify([
          skillName,
          skillCategory,
          skillProf,
          skillAliases,
        ])}
        onClose={() => setDrawer(null)}
        footer={(requestClose) => (
          <>
            {drawer?.kind === "skill" && drawer.item && (
              <button
                type="button"
                onClick={() =>
                  confirmDelete(
                    "esta skill",
                    `Se borrará "${drawer.item!.name}" y se quitará de los logros, proyectos, certificaciones y vistas que la usan.`,
                    () => deleteSkillMutation.mutate(drawer.item!.id),
                  )
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" onClick={requestClose} className="std-btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!skillName.trim() || saveSkillMutation.isPending}
              onClick={() => saveSkillMutation.mutate()}
              className="std-btn-primary"
            >
              Guardar
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="pe-skill-nombre" className="mb-1 block text-xs font-medium text-[var(--muted)]">Nombre *</label>
            <input
              id="pe-skill-nombre"
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              className="std-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pe-skill-categoria" className="mb-1 block text-xs font-medium text-[var(--muted)]">Categoría</label>
              <select
                id="pe-skill-categoria"
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value as SkillCategory)}
                className="std-input"
              >
                {SKILL_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pe-skill-nivel" className="mb-1 block text-xs font-medium text-[var(--muted)]">Nivel (1–5)</label>
              <select
                id="pe-skill-nivel"
                value={skillProf}
                onChange={(e) => setSkillProf(Number(e.target.value))}
                className="std-input"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label
              htmlFor="pe-skill-aliases"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Aliases (separados por coma)
            </label>
            <input
              id="pe-skill-aliases"
              type="text"
              value={skillAliases}
              onChange={(e) => setSkillAliases(e.target.value)}
              placeholder="Fabric, OneLake, DP-700"
              className="std-input"
            />
          </div>
        </div>
      </Drawer>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
