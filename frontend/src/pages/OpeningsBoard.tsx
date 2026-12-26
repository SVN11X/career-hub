import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, ExternalLink, RefreshCw, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import { Badge } from "../components/Badge";
import { Drawer } from "../components/Drawer";
import { LoadingList } from "../components/LoadingList";
import { Toast, type ToastMessage } from "../components/Toast";
import {
  activeFilters,
  applications,
  BAND_LABELS,
  COMPONENTS,
  daysText,
  DEFAULT_FILTERS,
  filterOpenings,
  FOLLOW_UP_DAYS,
  HIGH_SCORE,
  MIN_SCORE,
  MODALITY_LABELS,
  pickForToday,
  salaryText,
  SENIORITY_LABELS,
  STATUS_LABELS,
  statusSaved,
  technologyDemand,
  type Opening,
  type OpeningBand,
  type OpeningFilters,
  type OpeningStatus,
} from "../content/openings";

const BAND_TONES: Record<OpeningBand, "success" | "neutral" | "warning"> = {
  priority: "success",
  normal: "neutral",
  selective: "warning",
  old: "warning",
};

const DEMAND_LIMIT = 8;

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  return "No se pudo conectar con career-hub. Revisa que la aplicación esté abierta.";
}

function OpeningRow({ opening, onOpen }: { opening: Opening; onOpen: (id: string) => void }) {
  const salary = salaryText(opening);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(opening.id)}
        className="std-card flex w-full items-start gap-4 p-4 text-left transition-colors hover:border-[var(--ink)] active:bg-[var(--surface-subtle)]"
      >
        <span className="w-10 shrink-0 text-center">
          <span className="block text-xl font-bold tabular-nums">{opening.score}</span>
          <span className="block text-xs text-[var(--muted)]">puntos</span>
        </span>
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block break-words text-sm font-semibold">{opening.title}</span>
          <span className="block break-words text-xs text-[var(--muted)]">
            {[
              opening.company,
              MODALITY_LABELS[opening.modality] ?? opening.modality,
              opening.seniority && (SENIORITY_LABELS[opening.seniority] ?? opening.seniority),
              salary,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="flex flex-wrap gap-1.5">
            <Badge tone={BAND_TONES[opening.band]}>
              {BAND_LABELS[opening.band]}, {daysText(opening.age_days)}
            </Badge>
            {opening.renewed && <Badge>Fecha renovada</Badge>}
            {opening.possibly_closed && <Badge tone="danger">Posiblemente cerrada</Badge>}
            {opening.status !== "new" && <Badge tone="info">{STATUS_LABELS[opening.status]}</Badge>}
          </span>
        </span>
      </button>
    </li>
  );
}

function DemandList({
  title,
  items,
  total,
  onPick,
}: {
  title: string;
  items: [string, number][];
  total: number;
  onPick: (name: string) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.length === 0 && <p className="text-sm text-[var(--muted)]">Ninguna por ahora.</p>}
      <ul className="space-y-1">
        {items.slice(0, DEMAND_LIMIT).map(([name, amount]) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => onPick(name)}
              className="w-full rounded-[var(--radius-s)] px-2 py-1.5 text-left text-sm hover:bg-[var(--surface-subtle)]"
            >
              <span className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{name}</span>
                <span className="shrink-0 tabular-nums text-[var(--muted)]">
                  {amount} de {total}
                  <span className="sr-only"> ofertas. Buscar</span>
                </span>
              </span>
              <span className="mt-1 block h-1.5 rounded-[var(--radius-full)] bg-[var(--surface-subtle)]">
                <span
                  className="block h-full rounded-[var(--radius-full)] bg-[var(--ink)]"
                  style={{ width: `${(amount / total) * 100}%` }}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OpeningDetail({ opening }: { opening: Opening }) {
  const penalty = opening.components.seniority_penalty ?? 0;
  const salary = salaryText(opening);
  return (
    <div className="space-y-6 text-sm">
      <dl className="vibe-details">
        <dt>Antigüedad</dt>
        <dd>
          {BAND_LABELS[opening.band]}, {daysText(opening.age_days)}.
          {opening.renewed && " La empresa renovó la fecha, así que cuento desde que la vi."}
          {opening.possibly_closed && " Las últimas búsquedas no la encontraron, puede estar cerrada."}
        </dd>
        <dt>Condiciones</dt>
        <dd>
          {[
            MODALITY_LABELS[opening.modality] ?? opening.modality,
            opening.location,
            opening.seniority && (SENIORITY_LABELS[opening.seniority] ?? opening.seniority),
            salary ?? "Sin sueldo publicado",
          ]
            .filter(Boolean)
            .join(" · ")}
        </dd>
        <dt>Ya tienes</dt>
        <dd>{opening.matched_skills.join(", ") || "Ninguna skill en común"}</dd>
        <dt>Te falta</dt>
        <dd>{opening.missing_keywords.join(", ") || "Nada detectado"}</dd>
        {opening.recommended_view && (
          <>
            <dt>Vista de CV</dt>
            <dd>{opening.recommended_view}</dd>
          </>
        )}
      </dl>

      <section className="space-y-2">
        <h3 className="font-semibold">Por qué {opening.score} puntos</h3>
        {opening.disqualified_reason ? (
          <p>Quedó en cero por una regla de exclusión: {opening.disqualified_reason}</p>
        ) : (
          <ul className="space-y-1">
            {COMPONENTS.map(({ key, label, max }) => (
              <li key={key} className="flex justify-between gap-3">
                <span>{label}</span>
                <span className="shrink-0 tabular-nums text-[var(--muted)]">
                  {Math.round(opening.components[key] ?? 0)} de {max}
                </span>
              </li>
            ))}
            {penalty > 0 && (
              <li className="flex justify-between gap-3">
                <span>Nivel distinto al que buscas</span>
                <span className="shrink-0 tabular-nums text-[var(--muted)]">
                  menos {Math.round(penalty)}
                </span>
              </li>
            )}
          </ul>
        )}
      </section>

      {opening.description && (
        <section className="space-y-2">
          <h3 className="font-semibold">Descripción</h3>
          <p className="max-w-prose whitespace-pre-line break-words">{opening.description}</p>
        </section>
      )}
    </div>
  );
}

export function OpeningsBoard() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<OpeningFilters>(DEFAULT_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const closeDrawer = useCallback(() => setOpenId(null), []);

  const query = useQuery({ queryKey: ["openings"], queryFn: api.listOpenings, retry: false });
  const openings = useMemo(() => query.data?.openings ?? [], [query.data]);

  const statusMutation = useMutation({
    mutationFn: ({ opening, status }: { opening: Opening; status: OpeningStatus }) =>
      api.updateOpeningStatus(opening.id, status),
    onSuccess: (_, { opening, status }) => {
      void queryClient.invalidateQueries({ queryKey: ["openings"] });
      setOpenId(null);
      setToast({ tone: "success", text: statusSaved(opening, status) });
    },
    onError: (err) => {
      setOpenId(null);
      setToast({ tone: "error", text: errorText(err) });
    },
  });

  const today = useMemo(() => pickForToday(openings), [openings]);
  const demand = useMemo(() => technologyDemand(openings), [openings]);
  const sent = useMemo(() => applications(openings, new Date()), [openings]);
  const results = useMemo(() => filterOpenings(openings, filters), [openings, filters]);
  const opened = openings.find((o) => o.id === openId);

  const change = (patch: Partial<OpeningFilters>) => setFilters((prev) => ({ ...prev, ...patch }));
  const active = activeFilters(filters);
  const removeFilter = (key: keyof OpeningFilters) => {
    setFilters((prev) => ({ ...prev, [key]: DEFAULT_FILTERS[key] }));
    document.getElementById("openings-count")?.focus();
  };
  const searchFor = (name: string) => {
    setFilters({ ...DEFAULT_FILTERS, text: name, minScore: MIN_SCORE });
    document.getElementById("openings-search")?.focus();
  };

  if (query.isPending) {
    return <LoadingList label="Cargando ofertas..." rows={5} />;
  }

  if (query.isError) {
    return (
      <div
        role="alert"
        className="space-y-4 rounded-[var(--radius-m)] border border-[var(--bad)] bg-[var(--bad-bg)] p-6 text-sm text-[var(--bad)]"
      >
        <p>{errorText(query.error)}</p>
        <button
          type="button"
          className="std-btn-secondary"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "Conectando..." : "Reintentar"}
        </button>
      </div>
    );
  }

  if (!query.data.configured) {
    return (
      <section className="std-card space-y-4 p-6 text-sm">
        <h1 className="text-[length:var(--text-xl)] font-bold">Conecta tus ofertas</h1>
        <p className="max-w-prose text-[var(--muted)]">
          job-hunter guarda las ofertas en una base de datos de Neon. Falta su dirección.
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>En Neon, abre tu proyecto y copia la cadena de conexión.</li>
          <li>
            Pégala en el archivo <code>.env</code> de career-hub, después de{" "}
            <code className="break-all">JOB_HUNTER_DATABASE_URL=</code>
          </li>
          <li>Reinicia career-hub.</li>
        </ol>
      </section>
    );
  }

  return (
    <>
      <div className="space-y-10">
        <Toast message={toast} onDismiss={() => setToast(null)} />

        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="inline-flex items-center gap-2.5 text-[length:var(--text-xl)] font-bold">
                <Briefcase className="h-6 w-6 text-[var(--accent)]" aria-hidden="true" />
                Para hoy
              </h1>
              <p className="max-w-prose text-sm text-[var(--muted)]">
                Las mejores sin revisar, primero las más nuevas. Desde los 15 días solo entran con{" "}
                {HIGH_SCORE} puntos o más.
                {query.data.last_hunt_at &&
                  ` Última búsqueda: ${new Date(query.data.last_hunt_at).toLocaleString("es-CL", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}`}
              </p>
            </div>
            <button
              type="button"
              className="std-btn-secondary"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {query.isFetching ? "Actualizando..." : "Actualizar"}
            </button>
          </div>
          {today.length > 0 ? (
            <ul className="space-y-2">
              {today.map((o) => (
                <OpeningRow key={o.id} opening={o} onOpen={setOpenId} />
              ))}
            </ul>
          ) : (
            <p className="std-card p-6 text-sm text-[var(--muted)]">
              No queda nada urgente por revisar. Usa el buscador para ver el resto.
            </p>
          )}
        </section>

        {sent.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[length:var(--text-l)] font-bold">Seguimiento</h2>
            <ul className="space-y-2">
              {sent.map(({ opening, days, followUp }) => (
                <li key={opening.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(opening.id)}
                    className="std-card flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left text-sm transition-colors hover:border-[var(--ink)] active:bg-[var(--surface-subtle)]"
                  >
                    <span className="min-w-0 break-words">
                      <span className="font-semibold">{opening.title}</span>, {opening.company}
                    </span>
                    <Badge tone={followUp ? "warning" : "neutral"}>
                      Postulé {daysText(days)}
                      {followUp && ". Pregunta cómo va"}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[var(--muted)]">
              El aviso aparece a los {FOLLOW_UP_DAYS} días de postular.
            </p>
          </section>
        )}

        {demand.total > 0 && (
          <section className="space-y-3">
            <h2 className="text-[length:var(--text-l)] font-bold">Tecnologías más pedidas</h2>
            <p className="max-w-prose text-sm text-[var(--muted)]">
              En las {demand.total} ofertas abiertas con {MIN_SCORE} puntos o más. Elige una para
              buscarla.
            </p>
            <div className="std-card grid gap-6 p-5 sm:grid-cols-2">
              <DemandList
                title="Te falta"
                items={demand.missing}
                total={demand.total}
                onPick={searchFor}
              />
              <DemandList
                title="Ya la tienes"
                items={demand.have}
                total={demand.total}
                onPick={searchFor}
              />
            </div>
          </section>
        )}

        <section className="space-y-4">
          <h2 className="text-[length:var(--text-l)] font-bold">Buscar ofertas</h2>
          <form
            className="std-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={(e) => e.preventDefault()}
          >
            <label className="space-y-1.5 text-sm font-semibold sm:col-span-2 lg:col-span-3">
              <span>Cargo, empresa o tecnología</span>
              <input
                id="openings-search"
                type="search"
                className="std-input font-normal"
                value={filters.text}
                onChange={(e) => change({ text: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-sm font-semibold">
              <span>Estado</span>
              <select
                className="std-input font-normal"
                value={filters.status}
                onChange={(e) => change({ status: e.target.value as OpeningFilters["status"] })}
              >
                <option value="pending">Por decidir</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
                <option value="all">Todas, también las cerradas</option>
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold">
              <span>Puntaje</span>
              <select
                className="std-input font-normal"
                value={filters.minScore}
                onChange={(e) => change({ minScore: Number(e.target.value) })}
              >
                <option value={0}>Cualquiera</option>
                <option value={MIN_SCORE}>{MIN_SCORE} o más</option>
                <option value={HIGH_SCORE}>{HIGH_SCORE} o más</option>
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold">
              <span>Antigüedad</span>
              <select
                className="std-input font-normal"
                value={filters.maxAge ?? ""}
                onChange={(e) => change({ maxAge: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Cualquiera</option>
                <option value={7}>Hasta 7 días</option>
                <option value={14}>Hasta 14 días</option>
                <option value={30}>Hasta 30 días</option>
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold">
              <span>Modalidad</span>
              <select
                className="std-input font-normal"
                value={filters.modality}
                onChange={(e) => change({ modality: e.target.value })}
              >
                <option value="">Todas</option>
                {Object.entries(MODALITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold">
              <span>Nivel</span>
              <select
                className="std-input font-normal"
                value={filters.seniority}
                onChange={(e) => change({ seniority: e.target.value })}
              >
                <option value="">Todos</option>
                {Object.entries(SENIORITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-[var(--target-min)] items-center gap-2 self-end text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--accent)]"
                checked={filters.withSalary}
                onChange={(e) => change({ withSalary: e.target.checked })}
              />
              Con sueldo publicado
            </label>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              id="openings-count"
              role="status"
              tabIndex={-1}
              className="text-sm text-[var(--muted)]"
            >
              {results.length === 1 ? "1 oferta" : `${results.length} ofertas`}
            </p>
            {active.length > 1 && (
              <button
                type="button"
                className="std-btn-secondary"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  document.getElementById("openings-count")?.focus();
                }}
              >
                Quitar filtros
              </button>
            )}
          </div>
          {active.length > 0 && (
            <ul aria-label="Filtros activos" className="flex flex-wrap gap-2">
              {active.map(({ key, label }) => (
                <li key={key} className="min-w-0">
                  <button
                    type="button"
                    className="std-btn-secondary min-h-[var(--target-min)] max-w-full"
                    aria-label={`Quitar filtro: ${label}`}
                    onClick={() => removeFilter(key)}
                  >
                    <span className="truncate">{label}</span>
                    <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results.length > 0 ? (
            <ul className="space-y-2">
              {results.map((o) => (
                <OpeningRow key={o.id} opening={o} onOpen={setOpenId} />
              ))}
            </ul>
          ) : (
            <p className="std-card p-6 text-sm text-[var(--muted)]">
              Ninguna oferta cumple estos filtros. Quita alguno o prueba con otra palabra.
            </p>
          )}
        </section>
      </div>

      <Drawer
        open={opened !== undefined}
        title={opened?.title ?? ""}
        subtitle={opened?.company}
        onClose={closeDrawer}
        footer={
          opened && (
            <div className="flex w-full flex-wrap items-center gap-2">
              <a
                href={opened.url}
                target="_blank"
                rel="noreferrer"
                className="std-btn-primary mr-auto"
              >
                Ver oferta
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">(abre otra pestaña)</span>
              </a>
              {(Object.keys(STATUS_LABELS) as OpeningStatus[])
                .filter((status) => status !== opened.status)
                .map((status) => (
                  <button
                    key={status}
                    type="button"
                    className="std-btn-secondary"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate({ opening: opened, status })}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
            </div>
          )
        }
      >
        {opened && <OpeningDetail opening={opened} />}
      </Drawer>
    </>
  );
}
