import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, ExternalLink, FileCode2, Loader2, XCircle } from "lucide-react";
import { api } from "../api/client";
import { fetchCvFile, fetchCvManifest } from "../api/generated-cvs";
import { Badge } from "../components/Badge";
import { LoadError } from "../components/LoadError";
import { cvFileUrl, cvsAreBehind, type GeneratedCv } from "../content/generated-cvs";
import { routeHash } from "../content/routes";

export function GeneratedCvs() {
  const cvs = useQuery({ queryKey: ["generated-cvs"], queryFn: fetchCvManifest, retry: 1 });
  const snapshots = useQuery({ queryKey: ["snapshots"], queryFn: api.listSnapshots });

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-[length:var(--text-xl)] font-bold leading-tight">CV generados</h1>
        <p className="max-w-prose text-sm text-[var(--muted)]">
          Los PDF que cv-generator crea cada vez que publicas. Están en una página pública.
        </p>
        {cvs.data && cvs.data.artifacts.length > 0 && (
          <p className="text-sm text-[var(--muted)]">
            Generados el{" "}
            {new Date(cvs.data.generated_at).toLocaleString("es-CL", {
              dateStyle: "long",
              timeStyle: "short",
            })}
          </p>
        )}
      </header>

      {cvs.isPending && (
        <p role="status" className="std-card p-10 text-center text-sm text-[var(--muted)]">
          Buscando los CV...
        </p>
      )}

      {cvs.isError && (
        <LoadError
          message="No se pudieron cargar los CV generados. Revisa tu conexión."
          retrying={cvs.isFetching}
          onRetry={() => void cvs.refetch()}
        />
      )}

      {cvs.data && cvs.data.artifacts.length === 0 && (
        <p className="std-card p-6 text-sm text-[var(--muted)]">
          Todavía no hay CV generados. Se crean al{" "}
          <a
            href={routeHash({ screen: "sync", section: "bio" })}
            className="font-semibold text-[var(--accent)] underline"
          >
            publicar en GitHub
          </a>
          .
        </p>
      )}

      {cvs.data &&
        cvs.data.artifacts.length > 0 &&
        cvsAreBehind(cvs.data.generated_at, snapshots.data ?? []) && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-m)] border border-[var(--warn)]/40 bg-[var(--warn-bg)] p-4 text-sm text-[var(--warn)]"
          >
            <p>Publicaste cambios después de generar estos CV. Los nuevos tardan unos minutos.</p>
            <button
              type="button"
              disabled={cvs.isFetching}
              onClick={() => void cvs.refetch()}
              className="std-btn-secondary !min-h-[var(--target-min)]"
            >
              {cvs.isFetching ? "Buscando..." : "Buscar otra vez"}
            </button>
          </div>
        )}

      {cvs.data && cvs.data.artifacts.length > 0 && (
        <ul className="grid gap-6 sm:grid-cols-2">
          {cvs.data.artifacts.map((cv) => (
            <CvCard key={cv.view_slug} cv={cv} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CvCard({ cv }: { cv: GeneratedCv }) {
  // A link to another site opens the file instead of saving it, so the file is fetched first.
  const download = useMutation({
    mutationFn: (path: string) => fetchCvFile(cvFileUrl(path, cv)),
    onSuccess: (blob, path) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = path.split("/").pop() ?? "CV";
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const { pdf, latex } = cv;
  const image = cv.pngs[0];

  return (
    <li className="std-card flex min-w-0 flex-col gap-4 p-4 sm:p-5">
      {image && (
        <img
          src={cvFileUrl(image, cv)}
          alt={`Primera página del CV ${cv.display_name}`}
          width={1224}
          height={1584}
          loading="lazy"
          className="h-auto w-full rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface-subtle)]"
        />
      )}
      <div className="space-y-2">
        <h2 className="break-words text-lg font-semibold leading-snug">{cv.display_name}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{cv.page_count === 1 ? "1 página" : `${cv.page_count} páginas`}</Badge>
          <Badge tone={cv.ats_passed ? "success" : "danger"}>
            {cv.ats_passed ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <XCircle className="h-3 w-3" aria-hidden="true" />
            )}
            {cv.ats_passed ? "Pasa la revisión ATS" : "No pasa la revisión ATS"}
          </Badge>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {pdf && (
          <>
            <a
              href={cvFileUrl(pdf, cv)}
              target="_blank"
              rel="noreferrer"
              className="std-btn-primary"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Ver PDF
              <span className="sr-only">de {cv.display_name} (abre otra pestaña)</span>
            </a>
            <button
              type="button"
              disabled={download.isPending}
              onClick={() => download.mutate(pdf)}
              className="std-btn-secondary !min-h-[var(--target-min)]"
            >
              {download.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Descargar
              <span className="sr-only">el PDF de {cv.display_name}</span>
            </button>
          </>
        )}
        {latex && (
          <button
            type="button"
            disabled={download.isPending}
            onClick={() => download.mutate(latex)}
            className="std-btn-quiet"
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            LaTeX
            <span className="sr-only">de {cv.display_name}, versión editable</span>
          </button>
        )}
      </div>
      <p role="status" className="text-xs empty:hidden">
        {download.isSuccess && <span className="text-[var(--good)]">Archivo descargado.</span>}
        {download.isError && (
          <span className="text-[var(--bad)]">
            No se pudo descargar el archivo. Revisa tu conexión e intenta de nuevo.
          </span>
        )}
      </p>
    </li>
  );
}
