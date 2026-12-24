import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { useId } from "react";
import { api, ApiError } from "../api/client";
import { useSession } from "../api/session";

interface AchievementWordingSuggestProps {
  actionText: string;
  metricValue: string;
  impactSummary: string;
  onApply: (text: string) => void;
}

export function AchievementWordingSuggest({
  actionText,
  metricValue,
  impactSummary,
  onApply,
}: AchievementWordingSuggestProps) {
  const statusId = useId();
  const hosted = useSession().data?.hosted ?? false;
  const mutation = useMutation({
    mutationFn: () =>
      api.suggestAchievementWording({
        action_text: actionText,
        metric_value: metricValue.trim() || null,
        impact_summary: impactSummary.trim() || null,
      }),
  });

  const suggestion = mutation.data?.suggestion;
  const errorMessage =
    mutation.error instanceof ApiError
      ? mutation.error.message
      : mutation.error
        ? "No pude pedir la sugerencia. Revisa que el backend esté activo e inténtalo de nuevo."
        : null;

  // The local model runs only on the owner's computer.
  if (hosted) return null;

  return (
    <div className="space-y-3">
      <button
        type="button"
        className="std-btn-secondary"
        disabled={!actionText.trim() || mutation.isPending}
        aria-describedby={statusId}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        )}
        Sugerir redacción (modelo local)
      </button>

      <div id={statusId} role="status" aria-live="polite" className="space-y-3">
        {!actionText.trim() && !mutation.isPending && !suggestion && !errorMessage ? (
          <p className="text-xs text-[var(--muted)]">
            Escribe la acción para pedir una sugerencia. Se envía solo a tu modelo local.
          </p>
        ) : null}

        {mutation.isPending ? (
          <p className="text-xs text-[var(--muted)]">
            Pidiendo la sugerencia al modelo local. Puede tardar unos segundos.
          </p>
        ) : null}

        {errorMessage ? (
          <div
            className="rounded-[var(--radius-s)] bg-[var(--bad-bg)] px-3 py-2 text-xs text-[var(--bad)]"
            role="alert"
          >
            <p>{errorMessage}</p>
            <button
              type="button"
              className="mt-2 font-semibold underline underline-offset-2"
              onClick={() => mutation.mutate()}
            >
              Intentar de nuevo
            </button>
          </div>
        ) : null}

        {suggestion ? (
          <div className="space-y-2 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface-subtle)] p-3 text-xs">
            <p className="font-medium text-[var(--muted)]">Original</p>
            <p className="text-[var(--ink)]">{actionText}</p>
            <p className="pt-1 font-medium text-[var(--muted)]">
              Sugerencia ({mutation.data?.model})
            </p>
            <p className="text-sm font-medium text-[var(--ink)]">{suggestion}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                className="std-btn-primary"
                onClick={() => {
                  onApply(suggestion);
                  mutation.reset();
                }}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Usar sugerencia
              </button>
              <button
                type="button"
                className="std-btn-secondary"
                onClick={() => mutation.reset()}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Descartar
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
