import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Layers, Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  Experience,
  Project,
  TargetView,
  ViewItemType,
  ViewSelectionInput,
} from "../api/types";
import { ConfirmDialog, type Confirmation } from "../components/ConfirmDialog";
import { Drawer } from "../components/Drawer";
import { LoadError } from "../components/LoadError";
import { Toast, type ToastMessage } from "../components/Toast";
import { useLeaveWarning } from "../components/useLeaveWarning";
import { ViewSection } from "../components/ViewSection";
import { isCertification, OTHER_CREDENTIALS_LABEL } from "../content/credential-kind";
import { routeHash } from "../content/routes";
import { skillCategoryLabel } from "../content/skill-categories";
import {
  type CuratableItem,
  isWholeDraft,
  itemKey,
  mergeDraft,
  moveItem,
  selectionKey,
  setIncluded,
} from "../content/view-draft";

// New data replaces the unsaved selection, so coming back to the window must not load it.
const KEEP_DRAFT = { refetchOnWindowFocus: false } as const;

interface DraftEntry {
  item_type: ViewItemType;
  item_id: string;
  sort_order: number;
  is_visible: boolean;
}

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
  const [openSection, setOpenSection] = useState<string | null>(null);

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

  const sections = useMemo<{ label: string; items: CuratableItem[] }[]>(() => {
    const achievementsOf = (
      parent: Experience | Project,
      active: boolean,
    ): CuratableItem[] =>
      parent.achievements.map((a) => ({
        itemType: "achievement",
        itemId: a.id,
        title: a.action_text,
        subtitle: a.metric_value ?? "",
        skillNames: a.skills.map((s) => s.name),
        active,
        children: [],
      }));
    const certifications = (certificationsQuery.data ?? []).map((c): CuratableItem => ({
      itemType: "certification",
      itemId: c.id,
      title: c.name,
      subtitle: `${c.issuer}, ${c.issue_date}${c.cost === "free" ? ". Gratuita, no sale en el PDF" : ""}`,
      skillNames: c.skills.map((s) => s.name),
      active: c.status !== "expired",
      children: [],
    }));

    return [
      {
        label: "Cargos y logros",
        items: (experiencesQuery.data ?? []).map((e): CuratableItem => ({
          itemType: "experience",
          itemId: e.id,
          title: `${e.role_title} en ${e.company}`,
          subtitle: `${e.start_date} a ${e.is_current ? "hoy" : e.end_date ?? ""}`,
          skillNames: [],
          active: true,
          children: achievementsOf(e, true),
        })),
      },
      {
        label: "Proyectos",
        items: (projectsQuery.data ?? []).map((p): CuratableItem => ({
          itemType: "project",
          itemId: p.id,
          title: p.name,
          subtitle: p.tagline,
          skillNames: p.skills.map((s) => s.name),
          active: p.status !== "archived",
          children: achievementsOf(p, p.status !== "archived"),
        })),
      },
      {
        label: "Educación",
        items: (educationQuery.data ?? []).map((ed): CuratableItem => ({
          itemType: "education",
          itemId: ed.id,
          title: ed.degree,
          subtitle: `${ed.institution}, ${ed.start_date} a ${ed.end_date ?? "hoy"}`,
          skillNames: [],
          active: true,
          children: [],
        })),
      },
      { label: "Certificaciones", items: certifications.filter((c) => isCertification(c.title)) },
      {
        label: OTHER_CREDENTIALS_LABEL,
        items: certifications.filter((c) => !isCertification(c.title)),
      },
      {
        label: "Skills",
        items: (skillsQuery.data ?? []).map((s): CuratableItem => ({
          itemType: "skill",
          itemId: s.id,
          title: s.name,
          subtitle: skillCategoryLabel(s.category),
          skillNames: s.aliases,
          active: true,
          children: [],
        })),
      },
    ].filter((section) => section.items.length > 0);
  }, [
    experiencesQuery.data,
    projectsQuery.data,
    educationQuery.data,
    certificationsQuery.data,
    skillsQuery.data,
  ]);
  const allItems = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  useEffect(() => {
    if (!activeView) return;
    const existingByKey = new Map(
      activeView.selections.map((s) => [`${s.item_type}:${s.item_id}`, s]),
    );
    const nextDraft: Record<string, DraftEntry> = {};
    allItems
      .flatMap((item) => [item, ...item.children])
      .forEach((item, idx) => {
        const existing = existingByKey.get(itemKey(item));
        nextDraft[itemKey(item)] = {
          item_type: item.itemType,
          item_id: item.itemId,
          sort_order: existing ? existing.sort_order : (idx + 1) * 10 + 1000,
          is_visible: existing ? existing.is_visible : false,
        };
      });
    const keepChoices = unsaved && draftViewId.current === activeView.id;
    draftViewId.current = activeView.id;
    setSavedDraft(nextDraft);
    setDraftMap(keepChoices ? mergeDraft(draftMap, nextDraft) : nextDraft);
    // Only new data rebuilds the draft. The choices of the owner must not.
  }, [activeView, allItems]);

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

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-[length:var(--text-xl)] font-bold text-[var(--ink)]">
            <Layers className="h-6 w-6 text-[var(--accent)]" aria-hidden="true" />
            Vistas de CV
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Cada vista es una versión de tu CV. Elige una y abre una sección para cambiar qué
            incluye.
          </p>
        </div>
        <button
          type="button"
          onClick={() => leaveDraft(() => openCreateDrawer())}
          className="std-btn-secondary !min-h-[var(--target-min)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nueva vista
        </button>
      </div>

      {activeView ? (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-full sm:w-80">
                <label
                  htmlFor="vb-view"
                  className="mb-1 block text-xs font-medium text-[var(--muted)]"
                >
                  Vista
                </label>
                <select
                  id="vb-view"
                  value={activeView.id}
                  onChange={(e) => {
                    const viewId = e.target.value;
                    leaveDraft(() => setSelectedViewId(viewId));
                  }}
                  className="std-input font-semibold"
                >
                  {views.map((view) => (
                    <option key={view.id} value={view.id}>
                      {view.display_name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => openEditDrawer(activeView)}
                className="std-btn-quiet"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Titular, resumen y plantilla
              </button>
              <button
                type="button"
                onClick={() => leaveDraft(() => openCreateDrawer(activeView))}
                className="std-btn-quiet"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Duplicar
              </button>
            </div>
            <p className="text-sm text-[var(--ink)]">
              {isWholeDraft(draftMap) ? (
                "Incluye todo tu perfil activo, también lo que agregues después. Si quitas algo, lo nuevo ya no entra solo."
              ) : (
                <>
                  Incluye solo lo que marcaste.{" "}
                  <button
                    type="button"
                    onClick={() => setDraftMap(setIncluded(draftMap, allItems, allItems, false))}
                    className="min-h-6 font-semibold text-[var(--accent)] hover:underline"
                  >
                    Incluir todo el perfil
                  </button>
                </>
              )}
            </p>
          </div>

          {sections.length > 0 ? (
            <div className="std-card divide-y divide-[var(--line)] overflow-hidden">
              {sections.map(({ label, items }) => (
                <ViewSection
                  key={label}
                  label={label}
                  items={items}
                  draft={draftMap}
                  open={openSection === label}
                  onToggleOpen={() => setOpenSection(openSection === label ? null : label)}
                  onInclude={(targets, included) =>
                    setDraftMap(setIncluded(draftMap, allItems, targets, included))
                  }
                  onMove={(list, item, delta) =>
                    setDraftMap(moveItem(draftMap, list, item, delta))
                  }
                />
              ))}
            </div>
          ) : (
            <p className="std-card p-10 text-center text-sm text-[var(--muted)]">
              Tu perfil aún no tiene datos.{" "}
              <a
                href={routeHash({ screen: "editor", section: "experiences" })}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Agrega tu primer cargo
              </a>
            </p>
          )}

          <div role="status" className={unsaved ? "h-16" : ""}>
            {unsaved && (
              <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 border-t border-[var(--line)] bg-[var(--surface)] sm:bottom-0">
                <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
                  <p className="text-sm font-medium text-[var(--ink)]">Cambios sin guardar</p>
                  <button
                    type="button"
                    disabled={saveSelectionsMutation.isPending}
                    onClick={() => saveSelectionsMutation.mutate(draftMap)}
                    className="std-btn-accent"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    {saveSelectionsMutation.isPending ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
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
