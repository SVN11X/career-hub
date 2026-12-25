import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, ExternalLink, FileCode2, Loader2, XCircle } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client";
import { fetchCvFile, fetchCvManifest } from "../api/generated-cvs";
import { Badge } from "../components/Badge";
import { LoadError } from "../components/LoadError";
import {
  cvFileUrl,
  cvsAreBehind,
  cvStyle,
  cvStyles,
  splitFullProfile,
  type GeneratedCv,
} from "../content/generated-cvs";
import { routeHash } from "../content/routes";

export function GeneratedCvs() {
  const cvs = useQuery({ queryKey: ["generated-cvs"], queryFn: fetchCvManifest, retry: 1 });
  const snapshots = useQuery({ queryKey: ["snapshots"], queryFn: api.listSnapshots });
  const { full, roles } = splitFullProfile(cvs.data?.artifacts ?? []);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-[length:var(--text-xl)] font-bold leading-tight">CV generados</h1>
        <p className="max-w-prose text-sm text-[var(--muted)]">
          Tu perfil completo y una versión para cada cargo. Elige el estilo según dónde postulas. Los
          PDF se crean cada vez que publicas y están en una página pública.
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

      {full && <CvCard cv={full} featured />}

      {roles.length > 0 && (
        <section aria-labelledby="role-cvs" className="space-y-4">
          <h2 id="role-cvs" className="text-lg font-semibold">
            Por cargo
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2">
            {roles.map((cv) => (
              <li key={cv.view_slug} className="flex min-w-0">
                <CvCard cv={cv} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CvCard({ cv: main, featured = false }: { cv: GeneratedCv; featured?: boolean }) {
  const [template, setTemplate] = useState(main.cv_template);
  const styles = cvStyles(main);
  const cv = styles.find((s) => s.cv_template === template) ?? main;
  const style = cvStyle(cv.cv_template);
  const styleId = `cv-style-${main.view_slug}`;
  const Heading = featured ? "h2" : "h3";
  // A link to another site opens the file instead of saving it, so the file is fetched first.
  const download = useMutation({
    mutationFn: (path: string) =>
      fetchCvFile(cvFileUrl(path, path === main.latex ? main : cv)),
    onSuccess: (blob, path) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = path.split("/").pop() ?? "CV";
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const { pdf } = cv;
  // The editable file has one layout, so only the main style brings it.
  const { latex } = main;
  const image = cv.pngs[0];

  return (
    <article
      className={`std-card flex w-full min-w-0 flex-col gap-4 p-4 sm:p-5 ${
        featured ? "sm:grid sm:grid-cols-2 sm:items-start sm:gap-6" : ""
      }`}
    >
      {image && (
        <img
          src={cvFileUrl(image, cv)}
          alt={`Primera página del CV ${cv.display_name}, estilo ${style.label}`}
          width={1224}
          height={cv.cv_template === "moderncv" ? 1731 : 1584}
          loading="lazy"
          className="h-auto w-full rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface-subtle)]"
        />
      )}
      <div className="flex min-w-0 grow flex-col gap-4">
        <div className="space-y-2">
          <Heading className="break-words text-lg font-semibold leading-snug">
            {cv.display_name}
          </Heading>
          {featured && (
            <p className="text-sm text-[var(--muted)]">
              Todo tu recorrido en un solo CV. Úsalo como base. Para postular conviene la versión del
              cargo.
            </p>
          )}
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
        {styles.length > 1 && (
          <div className="space-y-1.5">
            <label htmlFor={styleId} className="text-sm font-semibold">
              Estilo <span className="sr-only">del CV {cv.display_name}</span>
            </label>
            <select
              id={styleId}
              aria-describedby={`${styleId}-use`}
              value={cv.cv_template}
              onChange={(e) => {
                setTemplate(e.target.value);
                download.reset();
              }}
              className="std-input min-h-[var(--target-min)]"
            >
              {styles.map((s) => (
                <option key={s.cv_template} value={s.cv_template}>
                  {cvStyle(s.cv_template).label}
                </option>
              ))}
            </select>
            <p id={`${styleId}-use`} className="text-sm text-[var(--muted)]">
              {style.use}
            </p>
          </div>
        )}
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
      </div>
    </article>
  );
}
