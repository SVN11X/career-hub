import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GitCompareArrows, Upload } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  ImportFile,
  ImportPreviewResponse,
  ImportSection,
  ImportSectionId,
} from "../api/types";
import { Badge } from "../components/Badge";
import { Toast, type ToastMessage } from "../components/Toast";

const SECTION_LABELS: Record<ImportSectionId, string> = {
  profile: "Perfil",
  experiences: "Experiencia",
  education: "Educación",
  certifications: "Certificaciones",
  skills: "Skills",
};

const SECTION_ORDER: ImportSectionId[] = [
  "profile",
  "experiences",
  "education",
  "certifications",
  "skills",
];

const FIELD_LABELS: Record<string, string> = {
  full_name: "Nombre",
  default_headline: "Titular",
  summary: "Resumen",
  location: "Ubicación",
  company: "Empresa",
  role_title: "Cargo",
  start_date: "Inicio",
  end_date: "Fin",
  short_context: "Descripción",
  description: "Descripción",
  institution: "Institución",
  degree: "Título",
  field_of_study: "Área de estudio",
  name: "Nombre",
  issuer: "Emisor",
  issue_date: "Emisión",
  expiry_date: "Vencimiento",
  credential_url: "URL de credencial",
  credential_id: "ID de credencial",
};

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return "No se pudo completar la importación.";
}

async function toImportFile(file: File): Promise<ImportFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return { name: file.name, content_base64: btoa(binary) };
}

function SectionBlock({
  id,
  section,
  selected,
  onToggle,
  disabled,
}: {
  id: ImportSectionId;
  section: ImportSection;
  selected: Set<string>;
  onToggle: (key: string) => void;
  disabled: boolean;
}) {
  const label = SECTION_LABELS[id];
  if (!section.provided) {
    return (
      <section className="std-card p-5" aria-labelledby={`import-${id}`}>
        <h3 id={`import-${id}`} className="text-base font-bold">
          {label}
        </h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          No se subió el archivo de esta sección.
        </p>
      </section>
    );
  }
  const changed = section.matched.filter((m) => m.differences.length > 0);
  return (
    <section className="std-card space-y-4 p-5" aria-labelledby={`import-${id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`import-${id}`} className="text-base font-bold">
          {label}
        </h3>
        <Badge tone="success">{section.new.length} nuevos</Badge>
        <Badge tone="warning">{changed.length} con diferencias</Badge>
        <Badge>{section.missing.length} solo en career-hub</Badge>
      </div>

      {section.new.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Nuevos en LinkedIn</legend>
          {section.new.map((item) => {
            const inputId = `import-key-${item.key}`;
            return (
              <div key={item.key} className="std-card-subtle p-3">
                <div className="flex items-start gap-3">
                  <input
                    id={inputId}
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
                    checked={selected.has(item.key)}
                    disabled={!item.importable || disabled}
                    onChange={() => onToggle(item.key)}
                  />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={inputId} className="block break-words text-sm font-medium">
                      {item.label}
                    </label>
                    {!item.importable && (
                      <p className="mt-1 text-xs text-[var(--warn)]">
                        No se puede importar. {item.reason}
                      </p>
                    )}
                    <dl className="mt-1 grid gap-x-3 gap-y-0.5 text-xs text-[var(--muted)] sm:grid-cols-[auto_1fr]">
                      {Object.entries(item.fields)
                        .filter(([, value]) => value)
                        .map(([field, value]) => (
                          <div key={field} className="contents">
                            <dt>{FIELD_LABELS[field] ?? field}</dt>
                            <dd className="m-0 whitespace-pre-wrap break-words">{value}</dd>
                          </div>
                        ))}
                    </dl>
                  </div>
                </div>
              </div>
            );
          })}
        </fieldset>
      )}

      {changed.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Ya están, con diferencias</h4>
          {changed.map((m) => (
            <div key={m.label} className="std-card-subtle space-y-2 p-3">
              <p className="break-words text-sm font-medium">{m.label}</p>
              {m.differences.map((d) => (
                <div key={d.field} className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold">
                      {FIELD_LABELS[d.field] ?? d.field} en LinkedIn
                    </p>
                    <p className="whitespace-pre-wrap break-words text-[var(--muted)]">
                      {d.linkedin || "Vacío"}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold">
                      {FIELD_LABELS[d.field] ?? d.field} en career-hub
                    </p>
                    <p className="whitespace-pre-wrap break-words text-[var(--muted)]">
                      {d.careerhub || "Vacío"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {section.missing.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold">Solo en career-hub</h4>
          <ul className="mt-1 list-disc pl-5 text-sm text-[var(--muted)]">
            {section.missing.map((m) => (
              <li key={m.label} className="break-words">
                {m.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {section.new.length === 0 && changed.length === 0 && section.missing.length === 0 && (
        <p className="text-sm text-[var(--muted)]">Todo coincide con career-hub.</p>
      )}
    </section>
  );
}

export function ImportCenter() {
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<ImportFile[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const previewMutation = useMutation({
    mutationFn: () => api.previewLinkedInImport(files),
    onSuccess: (res) => {
      setPreview(res);
      setSelected(new Set());
    },
    onError: (err) => {
      setPreview(null);
      setToast({ tone: "error", text: errorText(err) });
    },
  });

  const applyMutation = useMutation({
    mutationFn: () => api.applyLinkedInImport(files, [...selected]),
    onSuccess: (res) => {
      for (const key of [
        "profile",
        "experiences",
        "projects",
        "education",
        "certifications",
        "skills",
        "views",
        "sync-preview",
        "sync-diff",
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      const skipped = res.skipped.length
        ? ` ${res.skipped.length} no se importaron: ${res.skipped.map((s) => s.reason).join(" ")}`
        : "";
      setToast({
        tone: res.created.length > 0 ? "success" : "error",
        text: `Se importaron ${res.created.length} elementos.${skipped}`,
      });
      previewMutation.mutate();
    },
    onError: (err) => setToast({ tone: "error", text: errorText(err) }),
  });

  const onFilesChange = async (list: FileList | null) => {
    setPreview(null);
    setSelected(new Set());
    const picked = list ? Array.from(list) : [];
    setFileNames(picked.map((f) => f.name));
    try {
      setFiles(await Promise.all(picked.map(toImportFile)));
    } catch (err) {
      setFiles([]);
      setToast({ tone: "error", text: errorText(err) });
    }
  };

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const busy = previewMutation.isPending || applyMutation.isPending;

  return (
    <div className="space-y-6">
      <Toast message={toast} onDismiss={() => setToast(null)} />

      <section className="std-card space-y-4 p-6">
        <h1 className="inline-flex items-center gap-2.5 text-[length:var(--text-xl)] font-bold text-[var(--ink)]">
          <Upload className="h-6 w-6 text-[var(--accent)]" aria-hidden="true" />
          Importar desde LinkedIn
        </h1>
        <p className="max-w-prose text-sm text-[var(--muted)]">
          Descarga tu copia en LinkedIn: Configuración, Privacidad de datos, Obtener una copia de
          tus datos. Elige el archivo de datos más grande, porque la opción Perfil solo trae el
          titular y el resumen, sin cargos, educación ni aptitudes. Sube el zip o los CSV, compara
          y elige qué agregar. Nada existente se modifica ni se borra.
        </p>
        <div className="space-y-1.5">
          <label htmlFor="linkedin-export-files" className="block text-sm font-semibold">
            Archivos de la exportación (.zip o .csv)
          </label>
          <input
            id="linkedin-export-files"
            type="file"
            accept=".zip,.csv"
            multiple
            onChange={(e) => void onFilesChange(e.target.files)}
            className="std-input block w-full max-w-md"
          />
          {fileNames.length > 0 && (
            <p className="break-words text-xs text-[var(--muted)]">
              Seleccionados: {fileNames.join(", ")}
            </p>
          )}
        </div>
        <button
          type="button"
          className="std-btn-primary"
          disabled={files.length === 0 || busy}
          onClick={() => previewMutation.mutate()}
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          {previewMutation.isPending ? "Comparando..." : "Comparar"}
        </button>
      </section>

      {previewMutation.isError && !preview && (
        <div
          role="alert"
          className="rounded-[var(--radius-m)] border border-[var(--bad)] bg-[var(--bad-bg)] p-4 text-sm text-[var(--bad)]"
        >
          No se pudo comparar. Revisa los archivos y vuelve a intentarlo.
        </div>
      )}

      {!preview && !previewMutation.isPending && !previewMutation.isError && (
        <div className="std-card p-8 text-center text-sm text-[var(--muted)]">
          Aún no hay comparación. Elige los archivos y pulsa Comparar.
        </div>
      )}

      {previewMutation.isPending && !preview && (
        <div role="status" className="std-card p-8 text-center text-sm text-[var(--muted)]">
          Comparando con career-hub...
        </div>
      )}

      {preview && (
        <>
          <div className="space-y-4">
            {SECTION_ORDER.map((id) => (
              <SectionBlock
                key={id}
                id={id}
                section={preview.sections[id]}
                selected={selected}
                onToggle={toggle}
                disabled={busy}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="std-btn-accent"
              disabled={selected.size === 0 || busy}
              onClick={() => applyMutation.mutate()}
            >
              {applyMutation.isPending
                ? "Importando..."
                : `Importar seleccionados (${selected.size})`}
            </button>
            {selected.size === 0 && (
              <p className="text-sm text-[var(--muted)]">
                Marca al menos un elemento nuevo para importarlo.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
