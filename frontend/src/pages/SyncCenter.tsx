import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FolderOutput,
  GitCommitHorizontal,
  GitCompareArrows,
  Github,
  HardDrive,
  Hash,
  History,
  Linkedin,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { useState } from "react";
import { useSession } from "../api/session";
import { api, ApiError } from "../api/client";
import type { ChangeType, PublishMode, SnapshotDetail } from "../api/types";
import { Badge } from "../components/Badge";
import { getSectionIcon } from "../components/icons";
import { LoadError } from "../components/LoadError";
import { Modal } from "../components/Modal";
import { Toast, type ToastMessage } from "../components/Toast";

function changeTone(changeType: ChangeType): "success" | "warning" | "danger" {
  if (changeType === "added") return "success";
  if (changeType === "modified") return "warning";
  return "danger";
}

function changeLabel(changeType: ChangeType): string {
  if (changeType === "added") return "Nuevo";
  if (changeType === "modified") return "Editado";
  return "Eliminado";
}

function modeLabel(mode: PublishMode): string {
  return mode === "github" ? "GitHub" : "En este equipo";
}

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return "Error al ejecutar sincronización.";
}

export function SyncCenter() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [commitMessage, setCommitMessage] = useState("");
  const [forcePublish, setForcePublish] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showDiffDetails, setShowDiffDetails] = useState(false);
  const [inspectedSnapshot, setInspectedSnapshot] = useState<SnapshotDetail | null>(null);

  const diffQuery = useQuery({ queryKey: ["sync-diff"], queryFn: api.getSyncDiff });
  const previewQuery = useQuery({
    queryKey: ["sync-preview", "all"],
    queryFn: () => api.getSyncPreview(),
  });
  const snapshotsQuery = useQuery({ queryKey: ["snapshots"], queryFn: api.listSnapshots });

  const hosted = useSession().data?.hosted ?? false;
  const publishMutation = useMutation({
    mutationFn: (mode: PublishMode) =>
      api.publishSync({
        mode,
        commit_message: commitMessage.trim() || undefined,
        force: forcePublish,
      }),
    onSuccess: (res) => {
      setCommitMessage("");
      setForcePublish(false);
      void queryClient.invalidateQueries({ queryKey: ["sync-diff"] });
      void queryClient.invalidateQueries({ queryKey: ["snapshots"] });
      if (res.mode === "dry_run") {
        setToast({
          tone: "success",
          text: `Exportado en este equipo, en backend/exports/ (${res.snapshot.payload_hash.slice(0, 8)}).`,
        });
      } else {
        setToast({
          tone: "success",
          text: `Publicado en GitHub (${res.github_commit_sha?.slice(0, 8)}).`,
        });
      }
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const inspectMutation = useMutation({
    mutationFn: api.getSnapshot,
    onSuccess: (detail) => setInspectedSnapshot(detail),
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const downloadLinkedInMd = (markdown: string) => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "linkedin_sync.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  const diff = diffQuery.data;
  const preview = previewQuery.data;
  const snapshots = snapshotsQuery.data ?? [];

  if (diffQuery.isLoading) {
    return (
      <div className="std-card p-10 text-center text-sm text-[var(--muted)]">
        Calculando cambios...
      </div>
    );
  }

  if (diffQuery.isError || !diff) {
    return (
      <LoadError
        message="No se pudo consultar el estado de sincronización."
        retrying={diffQuery.isFetching}
        onRetry={() => void diffQuery.refetch()}
      />
    );
  }

  const canPublish = diff.has_changes || forcePublish;

  return (
    <div className="space-y-6">
      <Toast message={toast} onDismiss={() => setToast(null)} />

      {/* Clean hero sync status card */}
      <section className="std-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="inline-flex items-center gap-2.5 text-[length:var(--text-xl)] font-bold text-[var(--ink)]">
                <GitCompareArrows className="h-6 w-6 text-[var(--accent)]" aria-hidden="true" />
                Publicar
              </h1>
              {diff.has_changes ? (
                <Badge tone="warning">
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  {diff.is_initial_publish
                    ? "Primera publicación pendiente"
                    : `${diff.items.length} cambios`}
                </Badge>
              ) : (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Al día
                </Badge>
              )}
              <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--muted)]">
                <Hash className="h-3 w-3" aria-hidden="true" />
                {diff.current_hash.slice(0, 10)}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)]">
              {preview?.github_configured
                ? `GitHub activo: ${preview.orchestrator_repo}@${preview.orchestrator_branch}`
                : "Solo puedes exportar en este equipo. Para publicar en GitHub, configura GITHUB_TOKEN y ORCHESTRATOR_REPO en .env."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void diffQuery.refetch();
                void snapshotsQuery.refetch();
              }}
              aria-label="Buscar cambios otra vez"
              className="std-btn-icon"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            {!hosted && (
              <button
                type="button"
                disabled={!canPublish || publishMutation.isPending}
                onClick={() => publishMutation.mutate("dry_run")}
                className="std-btn-primary"
              >
                <FolderOutput className="h-4 w-4" aria-hidden="true" />
                Exportar en este equipo
              </button>
            )}
            <button
              type="button"
              disabled={!canPublish || !preview?.github_configured || publishMutation.isPending}
              onClick={() => publishMutation.mutate("github")}
              className="std-btn-accent"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              Publicar en GitHub
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4">
          <input
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder={`Mensaje opcional (ej. chore(career-hub): sync ${diff.current_hash.slice(0, 8)})`}
            aria-label="Mensaje de commit opcional"
            className="std-input !min-h-[2.35rem] max-w-md !text-xs"
          />
          {!diff.has_changes && (
            <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={forcePublish}
                onChange={(e) => setForcePublish(e.target.checked)}
              />
              Forzar exportación
            </label>
          )}
        </div>
      </section>

      {/* LinkedIn copyable cards (primary value!) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
            <Linkedin className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Bloques listos para LinkedIn ({diff.linkedin_blocks.length})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void copyText("full-md", diff.linkedin_sync_md)}
              className="std-btn-secondary"
            >
              {copiedKey === "full-md" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedKey === "full-md" ? "Copiado" : "Copiar todo"}
            </button>
            <button
              type="button"
              onClick={() => downloadLinkedInMd(diff.linkedin_sync_md)}
              className="std-btn-secondary"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              .md
            </button>
          </div>
        </div>

        {diff.linkedin_blocks.length === 0 ? (
          <div className="std-card flex items-center gap-2.5 p-5 text-sm text-[var(--muted)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--good)]" aria-hidden="true" />
            {diff.has_changes
              ? "Los cambios actuales solo afectan a vistas de CV y no requieren tocar LinkedIn."
              : "No hay bloques pendientes para copiar a LinkedIn."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {diff.linkedin_blocks.map((block) => {
              const BlockIcon = getSectionIcon(block.section_key);
              return (
                <div key={block.section_key} className="std-card flex flex-col overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-[0.45rem] bg-[var(--sand)] text-[var(--ink)]">
                        <BlockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-semibold text-[var(--ink)]">{block.title}</span>
                      <Badge tone={changeTone(block.change_type)}>
                        {changeLabel(block.change_type)}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(block.section_key, block.copy_text)}
                      className="std-btn-primary !min-h-[2rem] !px-3 !text-xs"
                    >
                      {copiedKey === block.section_key ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedKey === block.section_key ? "Copiado" : "Copiar"}
                    </button>
                  </div>
                  <pre
                    tabIndex={0}
                    role="region"
                    aria-label={`Texto de ${block.title}`}
                    className="max-h-52 overflow-auto whitespace-pre-wrap bg-[var(--surface-subtle)] p-4 font-sans text-xs leading-relaxed text-[var(--ink)]">
                    {block.copy_text}
                  </pre>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Collapsible structured diff */}
      <section className="std-card p-5">
        <button
          type="button"
          onClick={() => setShowDiffDetails((v) => !v)}
          aria-expanded={showDiffDetails}
          className="flex min-h-9 w-full items-center justify-between text-left"
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
            {showDiffDetails ? (
              <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
            )}
            Detalle de los cambios ({diff.items.length})
          </span>
          <span className="text-xs text-[var(--muted)]">
            {showDiffDetails ? "Ocultar" : "Ver"}
          </span>
        </button>

        {showDiffDetails && (
          <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-4">
            {diff.items.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">Sin diferencias.</p>
            ) : (
              diff.items.map((item, idx) => (
                <div
                  key={`${item.section}-${item.item_id}-${idx}`}
                  className="std-card-subtle flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <div>
                    <span className="text-xs font-medium text-[var(--muted)]">{item.section}</span>
                    <p className="text-sm font-medium text-[var(--ink)]">{item.label}</p>
                  </div>
                  <Badge tone={changeTone(item.change_type)}>
                    {changeLabel(item.change_type)}
                  </Badge>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Compact snapshots history */}
      <section className="std-card p-5">
        <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
          <History className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          Historial de publicaciones ({snapshots.length})
        </h2>
        {snapshots.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            Todavía no hay publicaciones. La primera quedará guardada aquí.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)]/60">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-[var(--muted)]">
                    {new Date(snap.published_at).toISOString().replace("T", " ").slice(0, 16)}
                  </span>
                  <Badge tone={snap.mode === "github" ? "info" : "neutral"}>
                    {snap.mode === "github" ? (
                      <Github className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <HardDrive className="h-3 w-3" aria-hidden="true" />
                    )}
                    {modeLabel(snap.mode)}
                  </Badge>
                  <span className="font-mono text-[var(--ink)]">
                    #{snap.payload_hash.slice(0, 10)}
                  </span>
                  {snap.github_commit_sha && (
                    <span className="inline-flex items-center gap-1 font-mono text-[var(--muted)]">
                      <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      {snap.github_commit_sha.slice(0, 8)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => inspectMutation.mutate(snap.id)}
                  className="std-btn-secondary !min-h-[2rem]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Ver
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={inspectedSnapshot !== null}
        title={
          inspectedSnapshot
            ? `Publicación #${inspectedSnapshot.payload_hash.slice(0, 10)} (${modeLabel(inspectedSnapshot.mode)})`
            : "Publicación"
        }
        onClose={() => setInspectedSnapshot(null)}
        wide
      >
        {inspectedSnapshot && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-[var(--muted)]">
                linkedin_sync.md
              </h4>
              <pre
                tabIndex={0}
                role="region"
                aria-label="linkedin_sync.md"
                className="max-h-56 overflow-auto rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--ink)]">
                {inspectedSnapshot.diff_summary_md || "(vacío)"}
              </pre>
            </div>
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-[var(--muted)]">
                profile.json
              </h4>
              <pre
                tabIndex={0}
                role="region"
                aria-label="profile.json"
                className="max-h-72 overflow-auto rounded-[var(--radius-s)] bg-[var(--code-bg)] p-3 font-mono text-xs text-[var(--code-ink)]">
                {inspectedSnapshot.payload_json}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
