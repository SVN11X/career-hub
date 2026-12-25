import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FileCode2,
  Filter,
  Layers,
  Plus,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
import type { TargetView, ViewItemType, ViewSelectionInput } from "../api/types";
import { Badge } from "../components/Badge";
import { ConfirmDialog, type Confirmation } from "../components/ConfirmDialog";
import { Drawer } from "../components/Drawer";
import { getSectionIcon } from "../components/icons";
import { LoadError } from "../components/LoadError";
import { Toast, type ToastMessage } from "../components/Toast";
import { useLeaveWarning } from "../components/useLeaveWarning";
import { skillCategoryLabel } from "../content/skill-categories";
import { mergeDraft, selectionKey } from "../content/view-draft";

// New data replaces the unsaved selection, so coming back to the window must not load it.
const KEEP_DRAFT = { refetchOnWindowFocus: false } as const;

interface CuratableItem {
  itemType: ViewItemType;
  itemId: string;
  title: string;
  subtitle: string;
  skillNames: string[];
}

interface DraftEntry {
  item_type: ViewItemType;
  item_id: string;
  sort_order: number;
  is_visible: boolean;
}

const SECTION_LABELS: Record<ViewItemType, string> = {
  experience: "Cargos",
  achievement: "Logros",
  project: "Proyectos",
  education: "Educación",
  certification: "Certificaciones",
  skill: "Skills",
};

const SECTION_ORDER: ViewItemType[] = [
  "experience",
  "achievement",
  "project",
  "education",
  "certification",
  "skill",
];

const CV_TEMPLATE_OPTIONS = [
  { value: "classic", label: "classic (clásica ATS)" },
  { value: "sb2nov", label: "sb2nov (compacta moderna)" },
  { value: "engineeringresumes", label: "engineeringresumes (ingeniería)" },
  { value: "engineeringclassic", label: "engineeringclassic (ejecutiva clásica)" },
  { value: "moderncv", label: "moderncv (moderna limpia)" },
  { value: "harvard", label: "harvard (académica y sobria)" },
  { value: "ember", label: "ember (editorial)" },
  { value: "ink", label: "ink (alto contraste)" },
  { value: "opal", label: "opal (minimalista)" },
] as const;

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return "Error inesperado.";
}

export function ViewBuilder() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [selectedViewId, setSelectedViewId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<ViewItemType>("experience");
  const [skillFilter, setSkillFilter] = useState<string>("");

  const [drawerMode, setDrawerMode] = useState<"create" | "edit" | null>(null);
  const [cloneSourceId, setCloneSourceId] = useState<string | null>(null);

  const [formSlug, setFormSlug] = useState("");
  const [formDisplayName, setFormDisplayName] = useState("");
  const [formHeadline, setFormHeadline] = useState("");
  const [formSummary, setFormSummary] = useState("");
  const [formTemplate, setFormTemplate] = useState("classic");
  const [formIsDefault, setFormIsDefault] = useState(false);

  const [draftMap, setDraftMap] = useState<Record<string, DraftEntry>>({});
  const [savedDraft, setSavedDraft] = useState<Record<string, DraftEntry>>({});
  const draftViewId = useRef<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const unsaved = selectionKey(draftMap) !== selectionKey(savedDraft);
  useLeaveWarning(unsaved);

  const viewsQuery = useQuery({ queryKey: ["views"], queryFn: api.listViews, ...KEEP_DRAFT });
  const experiencesQuery = useQuery({ queryKey: ["experiences"], queryFn: api.listExperiences, ...KEEP_DRAFT });
  const projectsQuery = useQuery({ queryKey: ["projects"], queryFn: api.listProjects, ...KEEP_DRAFT });
  const educationQuery = useQuery({ queryKey: ["education"], queryFn: api.listEducation, ...KEEP_DRAFT });
  const certificationsQuery = useQuery({
    queryKey: ["certifications"],
    queryFn: api.listCertifications,
    ...KEEP_DRAFT,
  });
  const skillsQuery = useQuery({ queryKey: ["skills"], queryFn: api.listSkills, ...KEEP_DRAFT });

  const views = viewsQuery.data ?? [];
  const activeView: TargetView | undefined = useMemo(
    () => views.find((v) => v.id === selectedViewId) ?? views[0],
    [views, selectedViewId],
  );

  useEffect(() => {
    if (!selectedViewId && views[0]) {
      setSelectedViewId(views[0].id);
    }
  }, [views, selectedViewId]);

  const allCuratableByType = useMemo<Record<ViewItemType, CuratableItem[]>>(() => {
    const exps = experiencesQuery.data ?? [];
    const projs = projectsQuery.data ?? [];
    const edus = educationQuery.data ?? [];
    const certs = certificationsQuery.data ?? [];
    const skills = skillsQuery.data ?? [];

    return {
      experience: exps.map((e) => ({
        itemType: "experience",
        itemId: e.id,
        title: `${e.role_title} @ ${e.company}`,
        subtitle: `${e.start_date} – ${e.is_current ? "Presente" : e.end_date ?? ""}`,
        skillNames: Array.from(
          new Set(e.achievements.flatMap((a) => a.skills.map((s) => s.name))),
        ),
      })),
      achievement: [
        ...exps.flatMap((e) =>
          e.achievements.map((a) => ({
            itemType: "achievement" as const,
            itemId: a.id,
            title: a.action_text,
            subtitle: `${e.role_title} @ ${e.company}${a.metric_value ? ` · ${a.metric_value}` : ""}`,
            skillNames: a.skills.map((s) => s.name),
          })),
        ),
        ...projs.flatMap((p) =>
          p.achievements.map((a) => ({
            itemType: "achievement" as const,
            itemId: a.id,
            title: a.action_text,
            subtitle: `${p.name}${a.metric_value ? ` · ${a.metric_value}` : ""}`,
            skillNames: a.skills.map((s) => s.name),
          })),
        ),
      ],
      project: projs.map((p) => ({
        itemType: "project",
        itemId: p.id,
        title: p.name,
        subtitle: p.tagline || p.status,
        skillNames: Array.from(
          new Set([
            ...p.skills.map((s) => s.name),
            ...p.achievements.flatMap((a) => a.skills.map((s) => s.name)),
          ]),
        ),
      })),
      education: edus.map((ed) => ({
        itemType: "education",
        itemId: ed.id,
        title: `${ed.degree} — ${ed.institution}`,
        subtitle: `${ed.start_date} – ${ed.end_date ?? "En curso"}`,
        skillNames: [],
      })),
      certification: certs.map((c) => ({
        itemType: "certification",
        itemId: c.id,
        title: c.name,
        subtitle: `${c.issuer} · ${c.issue_date}`,
        skillNames: c.skills.map((s) => s.name),
      })),
      skill: skills.map((s) => ({
        itemType: "skill",
        itemId: s.id,
        title: s.name,
        subtitle: `${skillCategoryLabel(s.category)} · Nivel ${s.proficiency}/5`,
        skillNames: [s.name, ...s.aliases],
      })),
    };
  }, [
    experiencesQuery.data,
    projectsQuery.data,
    educationQuery.data,
    certificationsQuery.data,
    skillsQuery.data,
  ]);

  useEffect(() => {
    if (!activeView) return;
    const existingByKey = new Map(
      activeView.selections.map((s) => [`${s.item_type}:${s.item_id}`, s]),
    );
    const nextDraft: Record<string, DraftEntry> = {};
    for (const type of SECTION_ORDER) {
      allCuratableByType[type].forEach((item, idx) => {
        const key = `${item.itemType}:${item.itemId}`;
        const existing = existingByKey.get(key);
        nextDraft[key] = {
          item_type: item.itemType,
          item_id: item.itemId,
          sort_order: existing ? existing.sort_order : (idx + 1) * 10 + 1000,
          is_visible: existing ? existing.is_visible : false,
        };
      });
    }
    const keepChoices = unsaved && draftViewId.current === activeView.id;
    draftViewId.current = activeView.id;
    setSavedDraft(nextDraft);
    setDraftMap(keepChoices ? mergeDraft(draftMap, nextDraft) : nextDraft);
    // Only new data rebuilds the draft. The choices of the owner must not.
  }, [activeView, allCuratableByType]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["views"] });
    void queryClient.invalidateQueries({ queryKey: ["sync-preview"] });
    void queryClient.invalidateQueries({ queryKey: ["sync-diff"] });
  };

  const openCreateDrawer = (source?: TargetView) => {
    if (source) {
      setCloneSourceId(source.id);
      setFormSlug(`${source.slug}-copy`);
      setFormDisplayName(`${source.display_name} (Copia)`);
      setFormHeadline(source.custom_headline ?? "");
      setFormSummary(source.custom_summary ?? "");
      setFormTemplate(source.cv_template);
      setFormIsDefault(false);
    } else {
      setCloneSourceId(null);
      setFormSlug("");
      setFormDisplayName("");
      setFormHeadline("");
      setFormSummary("");
      setFormTemplate("classic");
      setFormIsDefault(false);
    }
    setDrawerMode("create");
  };

  const openEditDrawer = (view: TargetView) => {
    setCloneSourceId(null);
    setFormSlug(view.slug);
    setFormDisplayName(view.display_name);
    setFormHeadline(view.custom_headline ?? "");
    setFormSummary(view.custom_summary ?? "");
    setFormTemplate(view.cv_template);
    setFormIsDefault(view.is_default);
    setDrawerMode("edit");
  };

  const saveViewMutation = useMutation({
    mutationFn: () => {
      if (drawerMode === "edit" && activeView) {
        return api.updateView(activeView.id, {
          slug: formSlug,
          display_name: formDisplayName,
          custom_headline: formHeadline.trim() || null,
          custom_summary: formSummary.trim() || null,
          cv_template: formTemplate,
          is_default: formIsDefault,
        });
      }
      return api.createView({
        slug: formSlug,
        display_name: formDisplayName,
        custom_headline: formHeadline.trim() || null,
        custom_summary: formSummary.trim() || null,
        cv_template: formTemplate,
        is_default: formIsDefault,
        clone_from_view_id: cloneSourceId,
      });
    },
    onSuccess: (saved) => {
      setDrawerMode(null);
      setSelectedViewId(saved.id);
      invalidateAll();
      setToast({ tone: "success", text: `Vista '${saved.display_name}' guardada.` });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const deleteViewMutation = useMutation({
    mutationFn: api.deleteView,
    onSuccess: () => {
      setDrawerMode(null);
      setSelectedViewId(null);
      invalidateAll();
      setToast({ tone: "success", text: "Vista eliminada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const saveSelectionsMutation = useMutation({
    mutationFn: (draft: Record<string, DraftEntry>) => {
      if (!activeView) throw new Error("No hay vista seleccionada.");
      const selections: ViewSelectionInput[] = Object.values(draft)
        .filter((entry) => entry.is_visible)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((entry, idx) => ({
          item_type: entry.item_type,
          item_id: entry.item_id,
          sort_order: (idx + 1) * 10,
          is_visible: true,
        }));
      return api.updateViewSelections(activeView.id, selections);
    },
    onSuccess: (_, draft) => {
      setSavedDraft(draft);
      invalidateAll();
      setToast({ tone: "success", text: "Selección guardada." });
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const leaveDraft = (onConfirm: () => void) => {
    if (!unsaved) {
      onConfirm();
      return;
    }
    setConfirmation({
      title: "¿Descartar la selección?",
      message: `Los cambios en "${activeView?.display_name}" no se han guardado.`,
      confirmLabel: "Descartar cambios",
      onConfirm: () => {
        setDraftMap(savedDraft);
        onConfirm();
      },
    });
  };

  const toggleItem = (item: CuratableItem) => {
    const key = `${item.itemType}:${item.itemId}`;
    setDraftMap((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return { ...prev, [key]: { ...current, is_visible: !current.is_visible } };
    });
  };

  const setSectionVisibility = (type: ViewItemType, visible: boolean) => {
    setDraftMap((prev) => {
      const next = { ...prev };
      for (const item of allCuratableByType[type]) {
        const key = `${item.itemType}:${item.itemId}`;
        const entry = next[key];
        if (entry) next[key] = { ...entry, is_visible: visible };
      }
      return next;
    });
  };

  const moveItemInSection = (type: ViewItemType, itemId: string, delta: -1 | 1) => {
    const items = [...allCuratableByType[type]].sort((a, b) => {
      const aOrder = draftMap[`${a.itemType}:${a.itemId}`]?.sort_order ?? 9999;
      const bOrder = draftMap[`${b.itemType}:${b.itemId}`]?.sort_order ?? 9999;
      return aOrder - bOrder;
    });
    const idx = items.findIndex((i) => i.itemId === itemId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= items.length) return;
    const currentItem = items[idx];
    const swapItem = items[target];
    if (!currentItem || !swapItem) return;

    items[idx] = swapItem;
    items[target] = currentItem;

    setDraftMap((prev) => {
      const next = { ...prev };
      items.forEach((item, orderIdx) => {
        const key = `${item.itemType}:${item.itemId}`;
        const existing = next[key];
        if (existing) next[key] = { ...existing, sort_order: (orderIdx + 1) * 10 };
      });
      return next;
    });
  };

  const normalizedFilter = skillFilter.trim().toLowerCase();
  const sectionItems = useMemo(() => {
    const ordered = [...allCuratableByType[activeSection]].sort((a, b) => {
      const aOrder = draftMap[`${a.itemType}:${a.itemId}`]?.sort_order ?? 9999;
      const bOrder = draftMap[`${b.itemType}:${b.itemId}`]?.sort_order ?? 9999;
      return aOrder - bOrder;
    });
    if (!normalizedFilter) return ordered;
    return ordered.filter(
      (item) =>
        item.skillNames.some((s) => s.toLowerCase().includes(normalizedFilter)) ||
        item.title.toLowerCase().includes(normalizedFilter),
    );
  }, [allCuratableByType, activeSection, draftMap, normalizedFilter]);

  const loads = [
    viewsQuery,
    experiencesQuery,
    projectsQuery,
    educationQuery,
    certificationsQuery,
    skillsQuery,
  ];
  if (loads.some((q) => q.isError && !q.data)) {
    return (
      <LoadError
        message="No se pudieron cargar tus vistas de CV. Tus datos no se han borrado."
        retrying={loads.some((q) => q.isFetching)}
        onRetry={() => loads.filter((q) => q.isError).forEach((q) => void q.refetch())}
      />
    );
  }
  if (loads.some((q) => q.isPending)) {
    return (
      <div role="status" className="std-card p-10 text-center text-sm text-[var(--muted)]">
        Cargando tus vistas...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toast message={toast} onDismiss={() => setToast(null)} />

      {/* Top row: view pills + actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-[length:var(--text-xl)] font-bold text-[var(--ink)]">
            <Layers className="h-6 w-6 text-[var(--accent)]" aria-hidden="true" />
            Vistas de CV
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Elige qué ítems y en qué orden entran en cada versión de tu perfil.
          </p>
        </div>
        <button type="button" onClick={() => leaveDraft(() => openCreateDrawer())} className="std-btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nueva vista
        </button>
      </div>

      {/* View pill strip */}
      <div className="flex flex-wrap items-center gap-2">
        {views.map((view) => {
          const active = activeView?.id === view.id;
          return (
            <button
              key={view.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (!active) leaveDraft(() => setSelectedViewId(view.id));
              }}
              className={`inline-flex min-h-[2.5rem] items-center gap-2 rounded-[var(--radius-full)] px-4 text-sm font-semibold transition-colors ${
                active
                  ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {view.is_default && (
                <Star
                  className={`h-3.5 w-3.5 ${active ? "text-[var(--accent)]" : "text-[var(--warn)]"}`}
                  aria-hidden="true"
                />
              )}
              <span>{view.display_name}</span>
              <span className="font-mono text-xs">{view.slug}</span>
            </button>
          );
        })}
      </div>

      {activeView ? (
        <div className="std-card space-y-5 p-6">
          {/* Active view summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  {activeView.display_name}
                </h2>
                <Badge>
                  <FileCode2 className="h-3 w-3 opacity-75" aria-hidden="true" />
                  {activeView.cv_template}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                {activeView.custom_headline || "Hereda el titular maestro por defecto."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEditDrawer(activeView)}
                className="std-btn-secondary"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Ajustes
              </button>
              <button
                type="button"
                onClick={() => leaveDraft(() => openCreateDrawer(activeView))}
                className="std-btn-secondary"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Duplicar
              </button>
              <button
                type="button"
                disabled={!unsaved || saveSelectionsMutation.isPending}
                onClick={() => saveSelectionsMutation.mutate(draftMap)}
                className="std-btn-accent !min-h-[2.25rem] !px-4 !text-xs"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Guardar selección
              </button>
            </div>
            <p role="status" className="w-full text-xs font-medium text-[var(--warn)] empty:hidden">
              {unsaved && "Tienes cambios sin guardar en esta vista."}
            </p>
            {!Object.values(draftMap).some((entry) => entry.is_visible) && (
              <p className="w-full text-sm text-[var(--ink)]">
                Sin ítems marcados, esta vista incluye todo tu perfil activo, también lo que agregues
                después. Marca ítems solo si quieres limitarla.
              </p>
            )}
          </div>

          {/* Section tabs + skill filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {SECTION_ORDER.map((type) => {
                const items = allCuratableByType[type];
                const activeCount = items.filter(
                  (i) => draftMap[`${i.itemType}:${i.itemId}`]?.is_visible,
                ).length;
                const active = activeSection === type;
                const SectionIcon = getSectionIcon(type);
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveSection(type)}
                    className={`inline-flex min-h-[2.2rem] items-center gap-1.5 rounded-[var(--radius-full)] px-3 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                        : "bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <SectionIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{SECTION_LABELS[type]}</span>
                    <span className="font-mono">
                      {activeCount}/{items.length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Filter
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={skillFilter}
                  onChange={(e) => setSkillFilter(e.target.value)}
                  placeholder="Filtrar por skill..."
                  aria-label="Filtrar ítems por skill"
                  className="std-input !min-h-[2.15rem] !w-44 !rounded-[var(--radius-full)] !pl-8 !text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setSectionVisibility(activeSection, true)}
                className="min-h-9 px-2 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setSectionVisibility(activeSection, false)}
                className="min-h-9 px-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
              >
                Ninguno
              </button>
            </div>
          </div>

          {/* Active section rows only (zero 60-checkbox wall!) */}
          <div className="space-y-1.5">
            {sectionItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                Sin ítems en esta sección.
              </p>
            ) : (
              sectionItems.map((item, idx) => {
                const checked = draftMap[`${item.itemType}:${item.itemId}`]?.is_visible ?? false;
                return (
                  <div
                    key={item.itemId}
                    className={`flex items-center justify-between gap-3 rounded-[0.75rem] border px-3.5 py-2.5 transition-colors ${
                      checked
                        ? "border-[var(--line)] bg-[var(--surface)]"
                        : "border-transparent bg-[var(--surface-subtle)]"
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(item)}
                        className="mt-1"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${checked ? "text-[var(--ink)]" : "text-[var(--muted)]"}`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--muted)]">{item.subtitle}</p>
                      </div>
                    </label>
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        disabled={idx === 0 || Boolean(normalizedFilter)}
                        onClick={() => moveItemInSection(activeSection, item.itemId, -1)}
                        aria-label="Subir orden"
                        className="std-btn-icon"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sectionItems.length - 1 || Boolean(normalizedFilter)}
                        onClick={() => moveItemInSection(activeSection, item.itemId, 1)}
                        aria-label="Bajar orden"
                        className="std-btn-icon"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="std-card p-10 text-center text-sm text-[var(--muted)]">
          Crea tu primera vista objetivo.
        </div>
      )}

      <Drawer
        open={drawerMode !== null}
        title={
          drawerMode === "edit"
            ? "Ajustes de vista"
            : cloneSourceId
              ? "Duplicar vista"
              : "Nueva vista"
        }
        draft={JSON.stringify([
          formSlug,
          formDisplayName,
          formHeadline,
          formSummary,
          formTemplate,
          formIsDefault,
        ])}
        onClose={() => setDrawerMode(null)}
        footer={(requestClose) => (
          <>
            {drawerMode === "edit" && activeView && (
              <button
                type="button"
                onClick={() =>
                  setConfirmation({
                    title: "¿Eliminar esta vista?",
                    message: `Se borrará "${activeView.display_name}" con su selección. Los datos de tu perfil no cambian. No se puede deshacer.`,
                    confirmLabel: "Eliminar",
                    onConfirm: () => deleteViewMutation.mutate(activeView.id),
                  })
                }
                className="std-btn-danger mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="std-btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!formSlug.trim() || !formDisplayName.trim() || saveViewMutation.isPending}
              onClick={() => saveViewMutation.mutate()}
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
              htmlFor="vb-form-nombre-visible"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Nombre visible *
            </label>
            <input
              id="vb-form-nombre-visible"
              type="text"
              value={formDisplayName}
              onChange={(e) => setFormDisplayName(e.target.value)}
              placeholder="Ej. Data & AI Engineer"
              className="std-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="vb-form-slug" className="mb-1 block text-xs font-medium text-[var(--muted)]">Slug *</label>
              <input
                id="vb-form-slug"
                type="text"
                value={formSlug}
                onChange={(e) => setFormSlug(e.target.value)}
                placeholder="data-ai"
                className="std-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="vb-form-plantilla" className="mb-1 block text-xs font-medium text-[var(--muted)]">Plantilla</label>
              <select
                id="vb-form-plantilla"
                value={formTemplate}
                onChange={(e) => setFormTemplate(e.target.value)}
                className="std-input"
              >
                {!CV_TEMPLATE_OPTIONS.some((opt) => opt.value === formTemplate) && formTemplate && (
                  <option value={formTemplate}>{formTemplate} (alias legado)</option>
                )}
                {CV_TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label
              htmlFor="vb-form-titular-personalizado"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Titular personalizado (opcional)
            </label>
            <input
              id="vb-form-titular-personalizado"
              type="text"
              value={formHeadline}
              onChange={(e) => setFormHeadline(e.target.value)}
              placeholder="Vacío = hereda el titular maestro"
              className="std-input"
            />
          </div>
          <div>
            <label
              htmlFor="vb-form-resumen-personalizado"
              className="mb-1 block text-xs font-medium text-[var(--muted)]"
            >
              Resumen personalizado (opcional)
            </label>
            <textarea
              id="vb-form-resumen-personalizado"
              rows={4}
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              placeholder="Vacío = hereda el resumen maestro"
              className="std-input"
            />
          </div>
          <label className="inline-flex min-h-[2rem] items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={formIsDefault}
              onChange={(e) => setFormIsDefault(e.target.checked)}
            />
            Marcar como vista por defecto
          </label>
        </div>
      </Drawer>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
