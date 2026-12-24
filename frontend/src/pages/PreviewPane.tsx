import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  GraduationCap,
  Hash,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  TrendingUp,
  User,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "../api/client";
import type {
  ContractAchievementV1,
  ContractCertificationV1,
  ContractEducationV1,
  ContractExperienceV1,
  ContractProjectV1,
  ContractSkillCatalogV1,
} from "../api/types";
import { Badge } from "../components/Badge";
import { Drawer } from "../components/Drawer";
import { getLinkIcon, getSkillCategoryIcon } from "../components/icons";
import { LoadError } from "../components/LoadError";
import { hideFreeCertifications } from "../content/certification-cost";
import { profileLinkLabel } from "../content/profile-links";

type PreviewTab = "document" | "json";

function orderByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const indexMap = new Map(ids.map((id, idx) => [id, idx]));
  return items
    .filter((item) => indexMap.has(item.id))
    .sort((a, b) => (indexMap.get(a.id) ?? 9999) - (indexMap.get(b.id) ?? 9999));
}

export function PreviewPane() {
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [tab, setTab] = useState<PreviewTab>("document");
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const previewQuery = useQuery({
    queryKey: ["sync-preview", selectedSlug || "all"],
    queryFn: () => api.getSyncPreview(selectedSlug || undefined),
  });

  const data = previewQuery.data;
  const contract = data?.contract;

  const viewSlugs = useMemo(() => {
    if (!contract) return [];
    return Object.values(contract.views).sort((a, b) =>
      a.is_default === b.is_default ? a.slug.localeCompare(b.slug) : a.is_default ? -1 : 1,
    );
  }, [contract]);

  const activeView = selectedSlug && contract ? contract.views[selectedSlug] : undefined;

  const projected = useMemo(() => {
    if (!contract) {
      return {
        headline: "",
        summary: "",
        experiences: [] as ContractExperienceV1[],
        projects: [] as ContractProjectV1[],
        education: [] as ContractEducationV1[],
        certifications: [] as ContractCertificationV1[],
        skills: [] as ContractSkillCatalogV1[],
      };
    }

    if (!activeView) {
      return {
        headline: contract.identity.default_headline,
        summary: contract.identity.summary,
        experiences: contract.experiences,
        projects: contract.projects,
        education: contract.education,
        certifications: contract.certifications,
        skills: contract.skills_catalog,
      };
    }

    const byType = activeView.include_ids_by_type;
    const projectAchievements = (achs: ContractAchievementV1[]): ContractAchievementV1[] =>
      orderByIds(achs, byType.achievements);

    return {
      headline: activeView.custom_headline || contract.identity.default_headline,
      summary: activeView.custom_summary || contract.identity.summary,
      experiences: orderByIds(contract.experiences, byType.experiences).map((exp) => ({
        ...exp,
        achievements: projectAchievements(exp.achievements),
      })),
      projects: orderByIds(contract.projects, byType.projects).map((proj) => ({
        ...proj,
        achievements: projectAchievements(proj.achievements),
      })),
      education: orderByIds(contract.education, byType.education),
      certifications: orderByIds(contract.certifications, byType.certifications),
      skills: orderByIds(contract.skills_catalog, byType.skills),
    };
  }, [contract, activeView]);

  const paidCertifications = useMemo(
    () => hideFreeCertifications(projected.certifications),
    [projected.certifications],
  );

  const resumeMutation = useMutation({
    mutationFn: (slug: string) => api.downloadJsonResume(slug || undefined),
    onSuccess: (blob, slug) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = slug ? `resume-${slug}.json` : "resume.json";
      link.click();
      URL.revokeObjectURL(url);
    },
  });

  const handleCopyJson = async () => {
    if (!data?.payload_json) return;
    await navigator.clipboard.writeText(data.payload_json);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJson = () => {
    if (!data?.payload_json) return;
    const blob = new Blob([data.payload_json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "profile.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (previewQuery.isLoading) {
    return (
      <div className="std-card p-10 text-center text-sm text-[var(--muted)]">
        Compilando vista previa...
      </div>
    );
  }

  if (previewQuery.isError || !data || !contract) {
    return (
      <LoadError
        message="No se pudo cargar la vista previa del contrato."
        retrying={previewQuery.isFetching}
        onRetry={() => void previewQuery.refetch()}
      />
    );
  }

  const warningCount = data.warnings.length;
  const errorCount = data.warnings.filter((w) => w.severity === "error").length;

  return (
    <div className="space-y-6">
      {/* Compact editorial toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <select
            aria-label="Seleccionar vista"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            className="std-input !w-auto max-w-full !min-h-[2.35rem] !rounded-[var(--radius-full)] !px-4 !text-xs font-semibold"
          >
            <option value="">Perfil maestro completo</option>
            {viewSlugs.map((v) => (
              <option key={v.id} value={v.slug}>
                {v.display_name} ({v.slug}){v.is_default ? " ★" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setWarningsOpen(true)}
            className={`inline-flex min-h-[2.35rem] items-center gap-1.5 rounded-[var(--radius-full)] border px-3.5 text-xs font-semibold transition-colors ${
              errorCount > 0
                ? "border-[var(--bad)]/40 bg-[var(--bad-bg)] text-[var(--bad)]"
                : warningCount > 0
                  ? "border-[var(--warn)]/40 bg-[var(--warn-bg)] text-[var(--warn)]"
                  : "border-[var(--good)]/40 bg-[var(--good-bg)] text-[var(--good)]"
            }`}
          >
            {warningCount === 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {warningCount === 0 ? "Calidad OK" : `${warningCount} alertas`}
          </button>

          <span className="hidden items-center gap-1 font-mono text-xs text-[var(--muted)] sm:inline-flex">
            <Hash className="h-3 w-3" aria-hidden="true" />
            {data.payload_hash.slice(0, 10)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[var(--radius-full)] border border-[var(--line)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              aria-pressed={tab === "document"}
              onClick={() => setTab("document")}
              className={`inline-flex min-h-[2.1rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3 text-xs font-semibold transition-colors ${
                tab === "document"
                  ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              CV
            </button>
            <button
              type="button"
              aria-pressed={tab === "json"}
              onClick={() => setTab("json")}
              className={`inline-flex min-h-[2.1rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3 text-xs font-semibold transition-colors ${
                tab === "json"
                  ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
          </div>
          <button type="button" onClick={handleDownloadJson} className="std-btn-secondary">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            profile.json
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => resumeMutation.mutate(selectedSlug)}
          disabled={resumeMutation.isPending}
          className="std-btn-secondary"
        >
          {resumeMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {resumeMutation.isPending ? "Generando..." : "Descargar JSON Resume"}
        </button>
        <p className="text-xs text-[var(--muted)]">
          Formato abierto que leen otras herramientas y temas de CV.
        </p>
        <p role="status" className="text-xs">
          {resumeMutation.isSuccess && (
            <span className="text-[var(--good)]">Archivo descargado.</span>
          )}
          {resumeMutation.isError && (
            <span className="text-[var(--bad)]">
              No se pudo generar el archivo. {resumeMutation.error.message} Intenta de nuevo.
            </span>
          )}
        </p>
      </div>

      {tab === "document" ? (
        <article className="std-card mx-auto max-w-3xl space-y-7 p-7 sm:p-10">
          <header className="space-y-2 border-b border-[var(--line)] pb-6">
            <h1 className="text-[length:var(--text-xl)] font-bold text-[var(--ink)]">
              {contract.identity.full_name || "Nombre sin definir"}
            </h1>
            <p className="text-sm font-medium leading-relaxed text-[var(--muted)]">
              {projected.headline || "Titular sin definir"}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs text-[var(--muted)]">
              {contract.identity.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                  {contract.identity.location}
                </span>
              )}
              {contract.identity.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                  {contract.identity.email}
                </span>
              )}
              {contract.identity.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                  {contract.identity.phone}
                </span>
              )}
              {Object.entries(contract.identity.links).map(([k, url]) => {
                const LinkIcon = getLinkIcon(k);
                return (
                  <a
                    key={k}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-6 items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                  >
                    <LinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {profileLinkLabel(k)}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </header>

          {projected.summary && (
            <section className="space-y-2">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <User className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Resumen
              </h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink)]">
                {projected.summary}
              </p>
            </section>
          )}

          {projected.experiences.length > 0 && (
            <section className="space-y-4">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <Briefcase className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Experiencia
              </h2>
              <div className="space-y-5">
                {projected.experiences.map((exp) => (
                  <div key={exp.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--ink)]">
                        {exp.role_title}{" "}
                        <span className="font-normal text-[var(--muted)]">@ {exp.company}</span>
                      </h3>
                      <span className="font-mono text-xs text-[var(--muted)]">
                        {exp.start_date} – {exp.is_current ? "Presente" : exp.end_date ?? ""}
                      </span>
                    </div>
                    {exp.achievements.length > 0 && (
                      <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--ink)]">
                        {exp.achievements.map((ach) => (
                          <li key={ach.id}>
                            {ach.action_text}
                            {ach.metric_value && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 font-semibold text-[var(--accent)]">
                                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                                ({ach.metric_value})
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {projected.projects.length > 0 && (
            <section className="space-y-3">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Proyectos
              </h2>
              <div className="space-y-4">
                {projected.projects.map((proj) => (
                  <div key={proj.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--ink)]">{proj.name}</h3>
                      {proj.repo_url && (
                        <span className="min-w-0 break-all font-mono text-xs text-[var(--muted)]">
                          {proj.repo_url}
                        </span>
                      )}
                    </div>
                    {proj.tagline && (
                      <p className="text-xs text-[var(--muted)]">{proj.tagline}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {projected.education.length > 0 && (
            <section className="space-y-3">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <GraduationCap className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Educación
              </h2>
              {projected.education.map((ed) => (
                <div key={ed.id} className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink)]">{ed.degree}</p>
                    <p className="text-xs text-[var(--muted)]">{ed.institution}</p>
                  </div>
                  <span className="font-mono text-xs text-[var(--muted)]">
                    {ed.start_date} – {ed.end_date ?? "En curso"}
                  </span>
                </div>
              ))}
            </section>
          )}

          {paidCertifications.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <Award className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Certificaciones
              </h2>
              {paidCertifications.map((cert) => (
                <div
                  key={cert.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                >
                  <span>
                    <strong className="font-semibold text-[var(--ink)]">{cert.name}</strong>{" "}
                    <span className="text-xs text-[var(--muted)]">· {cert.issuer}</span>
                  </span>
                  <span className="font-mono text-xs text-[var(--muted)]">{cert.issue_date}</span>
                </div>
              ))}
            </section>
          )}

          {projected.skills.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Skills
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {projected.skills.map((s) => {
                  const CatIcon = getSkillCategoryIcon(s.category);
                  return (
                    <Badge key={s.id}>
                      <CatIcon className="h-3 w-3 opacity-75" aria-hidden="true" />
                      {s.name}
                    </Badge>
                  );
                })}
              </div>
            </section>
          )}
        </article>
      ) : (
        <div className="std-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3">
            <span className="font-mono text-xs font-semibold text-[var(--ink)]">
              data/profile.json · v{contract.schema_version}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="std-btn-secondary"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <pre className="max-h-[75vh] overflow-auto bg-[var(--code-bg)] p-5 font-mono text-xs leading-relaxed text-[var(--code-ink)]">
            {data.payload_json}
          </pre>
        </div>
      )}

      <Drawer
        open={warningsOpen}
        title="Validación y calidad"
        subtitle={`Contrato v${contract.schema_version} · SHA-256 ${data.payload_hash.slice(0, 14)}`}
        onClose={() => setWarningsOpen(false)}
      >
        {data.warnings.length === 0 ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-s)] border border-[var(--good)]/40 bg-[var(--good-bg)] p-4 text-sm font-medium text-[var(--good)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Todo en orden. Cero alertas en esta vista.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {data.warnings.map((w, idx) => (
              <li
                key={`${w.code}-${w.item_id ?? idx}`}
                className={`flex items-start gap-2.5 rounded-[var(--radius-s)] border p-3 text-xs ${
                  w.severity === "error"
                    ? "border-[var(--bad)]/40 bg-[var(--bad-bg)] text-[var(--bad)]"
                    : "border-[var(--warn)]/40 bg-[var(--warn-bg)] text-[var(--warn)]"
                }`}
              >
                {w.severity === "error" ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="font-medium">{w.message}</p>
                  <p className="mt-0.5 font-mono">
                    {w.section} · {w.code}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </div>
  );
}
